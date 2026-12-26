/**
 * 2026-12-26 (the owner: "the arena … replaces the placement test; old steps import and are passed over; old results stay") — THE FORMER
 * PLACEMENT TEST ("explore", „Sprawdź, ile już umiesz"), what is left of it:
 *   passed over   an old step in a story is never stood on: from the step before it, as the first step, inside a detour, at the end, and
 *                 from a place kept on it before the change; several in a row; also one whose way on is written as "next"
 *   not offered   no step of the story path, no point on the world map's line, not in the palette of the editor (an old one keeps its name
 *                 and its exit there); no word and no file of the test in the app
 *   kept          what it credited (`~placed.<tower>`) still opens and wins towers; the old answers still count
 *   the arena     stands at every size instead: the whole world, a region, a sub-region, a tower, a tower with its foundation; the
 *                 guardians come in groups of a manageable size
 *
 *   node scripts/app-wm-placement-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-placement-'));
const entries = {
  graph: 'src/app/cogita/worldmap/wmGraph.ts', lines: 'src/app/cogita/worldmap/wmLines.ts', state: 'src/app/cogita/worldmap/wmState.ts',
  fx: 'src/app/cogita/worldmap/wmFixtures.ts', runs: 'src/app/cogita/worldmap/wmRuns.ts', flow: 'src/app/cogita/flow.ts', story: 'src/app/cogita/storyPath.ts',
  run: 'src/app/cogita/runningStory.ts', logic: 'src/app/cogita/logic.ts', model: 'src/app/cogita/worldmap/model/index.ts', challenge: 'src/app/cogita/worldmap/model/challenge.ts'
};
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [G, L, S, F, R, FL, SP, RS, LG, M, CH] = await Promise.all(Object.keys(entries).map(load));
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* -- Passed over ------------------------------------------------------------------------------------------------------------------------- */
const node = (id, type, config = {}) => ({ id, type, config, x: 0, y: 0 });
const edge = (from, out, to) => ({ id: `${from}-${out}`, from, out, to, in: 'in' });
const flowOf = (id, nodes, edges, start = nodes[0].id) => FL.readFlow(id, { start, graph: { nodes, edges } });
const facts = () => ({ values: {}, knowness: () => 0, answered: () => null, mode: 'self' });
const ctx = (flows = []) => ({ facts, flows: (id) => flows.find((f) => f.id === id), members: () => [] });
{
  const test = (config = {}) => node('x', 'explore', { scope: ['A'], modes: ['adaptive', 'target'], targetLevels: [1, 2, 3], title: 'Sprawdź, ile już umiesz', ...config });
  const line = flowOf('f', [node('a', 'show'), test(), node('b', 'show'), node('z', 'end')], [edge('a', 'next', 'x'), edge('x', 'done', 'b'), edge('b', 'next', 'z')]);
  const go = (flow, state, exit, c = ctx([flow])) => FL.advance(flow, state, exit, c);
  check('from the step before it: straight to the step after it', go(line, FL.startFlow(line), 'next').step, 'b');
  const kept = (flow, at, visited) => RS.startRun(flow, { at, visited }, ctx([flow])).state;
  check('a place kept on it before the change: the learner stands on the next step, what was visited stays', [kept(line, 'x', ['a', 'x']).step, kept(line, 'x', ['a', 'x']).ended, kept(line, 'x', ['a', 'x']).visited.includes('a')], ['b', false, true]);
  const first = flowOf('g', [test(), node('b', 'show'), node('z', 'end')], [edge('x', 'done', 'b'), edge('b', 'next', 'z')]);
  check('as the first step: the story begins with the step after it', kept(first, undefined, undefined).step, 'b');
  const three = flowOf('h', [node('a', 'show'), node('x1', 'explore'), node('x2', 'explore'), node('c', 'condition', { condition: { type: 'value', value: 'v', op: 'ge', than: 1 } }), node('b', 'show'), node('n', 'show')], [edge('a', 'next', 'x1'), edge('x1', 'done', 'x2'), edge('x2', 'done', 'c'), edge('c', 'yes', 'b'), edge('c', 'no', 'n')]);
  check('several in a row, then a condition that goes on by itself (the value is not there: no)', go(three, FL.startFlow(three), 'next').step, 'n');
  const last = flowOf('i', [node('a', 'show'), test()], [edge('a', 'next', 'x')]);
  check('as the last step (nothing after it): the story is over, nobody is stuck on it', [go(last, FL.startFlow(last), 'next').ended, kept(last, 'x', ['a']).ended], [true, true]);
  const asNext = flowOf('j', [node('a', 'show'), test(), node('b', 'show')], [edge('a', 'next', 'x'), edge('x', 'next', 'b')]);
  check('its way on written as "next" (older content)', go(asNext, FL.startFlow(asNext), 'next').step, 'b');
  const both = flowOf('k', [node('a', 'show'), test({ of: 'slide' }), node('b', 'show'), node('c', 'show')], [edge('a', 'next', 'x'), edge('x', 'done', 'b'), edge('x', 'next', 'c')]);
  check('with its own slide (it spoke of the test) and two ways: "done" leads, the slide is passed over too', go(both, FL.startFlow(both), 'next').step, 'b');

  const sub = flowOf('sub', [test(), node('s', 'show'), node('z', 'end')], [edge('x', 'done', 's'), edge('s', 'next', 'z')]);
  const main = flowOf('main', [node('d', 'detour', { flow: 'sub' }), node('b', 'show')], [edge('d', 'done', 'b')]);
  const all = (id) => [sub, main].find((f) => f.id === id);
  const inside = RS.stepRun(RS.startRun(main, {}, ctx([sub, main])), all, 'enter', ctx([sub, main])).run.state;
  check('a detour whose story begins with it: inside, on the step after it', [inside.flow, inside.step], ['sub', 's']);
  const again = RS.resumeInside(RS.startRun(main, { at: 'd' }, ctx([sub, main])), [{ flow: 'sub', step: 'x' }], all, ctx([sub, main]), () => undefined).state;
  check('… and a place kept on it inside the detour', [again.flow, again.step], ['sub', 's']);

  /* -- Not offered ------------------------------------------------------------------------------------------------------------------------ */
  const path = SP.storyPath(line, SP.stepWorkOf(() => []), (id) => id);
  check('the story path has no part for it (the two slides stay)', [path.parts.some((p) => p.steps.length === 1 && p.steps[0] === 'x'), path.parts.reduce((n, p) => n + p.steps.filter((s) => s === 'a' || s === 'b').length, 0)], [false, 2]);
  const kind = FL.FLOW_PALETTE.kinds.get('explore');
  check('the editor: retired (not offered), an old step keeps its name and its one exit', [kind.retired, kind.label !== '', kind.ports({}).outputs.map((p) => p.id), [...FL.FLOW_PALETTE.kinds.values()].filter((k) => k.retired).map((k) => k.type)], [true, true, ['done'], ['explore']]);
  const editor = await readFile('src/app/cogita/GraphEditor.tsx', 'utf8');
  check('… and the palette of the editor leaves retired kinds out', /of palette\.kinds\.values\(\)\) if \(k\.retired !== true\)/.test(editor), true);
  const ways = [];
  for (const e of await readdir('src/app', { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || !/\.tsx?$/.test(e.name)) continue;
    const text = await readFile(join(e.parentPath ?? e.path, e.name), 'utf8');
    if (/PlacementStep|placementWorld|wmPlacement|cogitaWorld\.placement/.test(text)) ways.push(e.name);
  }
  check('no file of the app still opens it', ways, []);
  const words = [];
  for (const l of ['en', 'de', 'pl']) for (const f of ['cogitaWorld', 'cogitaRegions', 'cogitaLearn']) {
    const j = JSON.parse(await readFile(`src/locales/${l}/${f}.json`, 'utf8'));
    if (j.placement !== undefined || j.implied?.placement !== undefined || j.badge?.actCheck !== undefined || j.region?.checkTitle !== undefined) words.push(`${l}/${f}`);
  }
  check('no word of it is left in the three languages', words, []);
}

/* -- Worlds of towers (n questions each), only with prerequisites -------------------------------------------------------------------------- */
function towers(spec, flows = []) {
  const ents = [];
  const cards = [];
  for (const [id, needs, n = 4] of spec) {
    ents.push({ id, kinds: ['turm'], label: `Turm ${id}`, refs: needs.map((to) => ({ field: 'wymaga', to, prerequisite: 'up', structure: 'up' })) });
    for (let i = 0; i < n; i += 1) {
      ents.push({ id: `q/${id}/${i}`, kinds: ['question'], label: `Frage ${id} ${i + 1}`, refs: [{ field: 'about', to: id }] });
      cards.push({ key: `q/${id}/${i}`, question: `q/${id}/${i}`, about: [id] });
    }
  }
  return { entries: ents, cards, flows };
}
/* A → B, C → D (join) → E;  A → B → X (a chain over B) */
const WORLD = towers([['A', []], ['B', ['A']], ['C', ['A']], ['D', ['B', 'C']], ['E', ['D']], ['X', ['B']]]);
function open(input, { placed = {}, levels = {}, knowness = {}, setting = { levels: 1, openAt: null } } = {}) {
  const world = G.readWorld(input);
  const lines = L.linesOf(world, input.flows);
  const learner = { ...F.fakeLearner({ levels, knowness }), placed: (p) => placed[p] ?? 0 };
  return { world, lines, state: S.stateOf(world, lines, learner, { levels: setting.levels, knownShare: 1, openAt: setting.openAt }) };
}

/* -- The line on the world map ------------------------------------------------------------------------------------------------------------- */
{
  const story = (withTest) => ({
    id: 'L', name: 'Linia', unit: 'A', graph: {
      nodes: [node('a', 'show', { of: 'A' }), ...(withTest ? [node('x', 'explore', { scope: ['A'] })] : []), node('b', 'show', { of: 'B' }), node('z', 'end')],
      edges: withTest ? [edge('a', 'next', 'x'), edge('x', 'done', 'b'), edge('b', 'next', 'z')] : [edge('a', 'next', 'b'), edge('b', 'next', 'z')]
    }, start: 'a'
  });
  const shape = (withTest) => { const f = FL.readFlow('L', story(withTest)); const ls = L.linesOf(G.readWorld(WORLD), [f]); return [...ls.sections.values()].map((s) => [s.from, s.to, (s.steps ?? s.points ?? []).length]); };
  check('the line on the map: with the old step exactly as without it (no point of its own)', shape(true), shape(false));
}

/* -- Old results stay ---------------------------------------------------------------------------------------------------------------------- */
{
  const both = open(WORLD, { placed: { A: 1, B: 1, X: 1 } });
  check('credits: A, B and X credited — all placed, X passable', [both.state.places.get('A').placed > 0, both.state.places.get('B').placed > 0, both.state.places.get('X').passable], [true, true, true]);
  const withdrawn = open(WORLD, { placed: { A: 0, B: 1, X: 1 } });
  check('withdrawal of A: B and X lose their credit (they need their prerequisites passable) — no own cascade', [withdrawn.state.places.get('B').placed, withdrawn.state.places.get('X').placed, withdrawn.state.places.get('X').passable], [0, 0, false]);
  const p = open(WORLD, { placed: { A: 1 }, setting: { levels: 3, openAt: 2 } });
  check('credit gives the level needed to go on (openAt 2 of 3 levels): level 2, passable = won; card knowness unchanged', [p.state.places.get('A').level, p.state.places.get('A').passable, p.state.places.get('A').conquered, p.state.band('q/A/0')], [2, true, true, 'unseen']);
  const none = open(WORLD, { placed: { A: 1 }, setting: { levels: 0, openAt: null } });
  check('without levels a credit means "conquered (placed)"', [none.state.places.get('A').conquered, none.state.places.get('A').placed > 0], [true, true]);
  check('credit level = the winning level: openAt (at least 1); without openAt the last one; without levels the one rule', [R.winLevelOf({ levels: 3, openAt: 2 }), R.winLevelOf({ levels: 3, openAt: 0 }), R.winLevelOf({ levels: 3, openAt: null }), R.winLevelOf({ levels: 0, openAt: null })], [2, 1, 3, 1]);
  check('the stored credits are read under the same key as ever', M.PLACED_PREFIX, '~placed.');
}

/* -- The arena at every size --------------------------------------------------------------------------------------------------------------- */
{
  /* two regions r (sub-regions r/a, r/b) and s: 4 + 4 + 40 towers, a chain in each */
  const spec = [], regionOf = new Map();
  const chain = (k, n) => { for (let i = 0; i < n; i += 1) { spec.push([`${k}${i}`, i === 0 ? [] : [`${k}${i - 1}`], 2]); regionOf.set(`${k}${i}`, k); } };
  chain('a', 4); chain('b', 4); chain('s', 40);
  const ids = spec.map((x) => x[0]), of = (k) => ids.filter((id) => regionOf.get(id) === k);
  const mw = M.buildModelWorld({
    towers: spec.map(([id, needs]) => ({ id, needs, groups: [`${id}/0`, `${id}/1`] })), cardGroup: new Map(spec.flatMap(([id]) => [0, 1].map((i) => [`q/${id}/${i}`, `${id}/${i}`]))),
    regions: [{ key: 'r', parent: null, towers: [...of('a'), ...of('b')] }, { key: 'r/a', parent: 'r', towers: of('a') }, { key: 'r/b', parent: 'r', towers: of('b') }, { key: 's', parent: null, towers: of('s') }]
  });
  const now = Date.UTC(2026, 11, 26), st = M.buildModel(mw, [], now);
  const cw = CH.challengeWorldOf(mw);
  const start = (target) => CH.startChallenge(cw, st, target, now, 'c');
  const size = (target) => new Set(start(target).towers).size;
  check('the whole world, a region, a sub-region, a tower, a tower with its foundation: each has its challenge', [
    size({ kind: 'region', region: M.ROOT }), size({ kind: 'region', region: 'r' }), size({ kind: 'region', region: 'r/a' }), size({ kind: 'tower', tower: 'a3' }), size({ kind: 'foundation', tower: 'a3' })
  ], [48, 8, 4, 1, 4]);
  const world = start({ kind: 'region', region: M.ROOT });
  check(`… and its guardians come in groups of at most ${CH.GROUP_MAX}, together everybody once`, [Math.max(...world.groups.map((g) => g.towers.length)) <= CH.GROUP_MAX, world.groups.flatMap((g) => g.towers).length, new Set(world.groups.flatMap((g) => g.towers)).size], [true, 48, 48]);
}

if (failed > 0) { console.error(`app-wm-placement-check: ${failed} failed, ${passed} passed`); process.exit(1); }
console.log(`app-wm-placement-check: ${passed} checks passed`);
