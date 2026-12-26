/**
 * 2026-12-26 (documentation/COGITA-ORDER.md D7) — ONE NEXT STEP EVERYWHERE. Over a made-up world (`lib/madeUpWorld.mjs`, no browser):
 *   N1 the same learner gets the same step through the map's own data (`mapDataOf`, its island and its regions) and through `nextOfBase`
 *      (without the map) — five learners, from "nothing yet" to "everything known"
 *   N2 a path left in the middle: the last one left is offered, after a begun story and before a laboratory; not when its tower is won,
 *      not at its first step, not once it is travelled
 *   N3 the goal: a region, a tower (its region), a story (also when not begun; gone when it is finished), kept as a place `goal:<base>`
 *      that shows in no list of stories; the region the learner is in wins over it on the map
 *   N3b a story that is closed (its person still asks) is never offered: the tower that leads to it, on the map and without it; a story on a flow
 *      left halfway goes on, the one left last first; the ending that waits leads to the towers it waits for
 *   N4 words and an address for every kind of step, in three languages (no key left, no empty button)
 *   N4b a class task "repeat": what is due at a tower counts as on the map (won towers only, each question group once)
 *   N5 the task in the address (`go`): written, read once, taken out, everything else stays
 *   N6 the regions as a list: which fade, what is known in each (every question once)
 *   N7 how long it takes with 600 towers and 6 000 questions (said, and never above a generous limit)
 *
 *   node scripts/app-next-everywhere-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
const locale = await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LARGE, SMALL, madeUpAnswers, madeUpWorld } from './lib/madeUpWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-next-everywhere-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const C = `${app}cogita/`;
await writeFile(entry, [
  `export { memoryBase } from '${C}memoryBase';`, `export { nextOfBase } from '${C}learnNext/nextOfBase';`, `export { nextWords, nextNames } from '${C}learnNext/nextWords';`,
  `export { goalOf, keepGoal, sameGoal, GOAL_POSITION } from '${C}learnNext/goal';`, `export { withGo, withoutGo, goOf } from '${C}learnNext/worldGo';`,
  `export { mapDataOf } from '${C}worldmap/regions/useMapData';`, `export { islandAnchors } from '${C}worldmap/regions/rgView';`, `export { layersOf, storyPositionOf } from '${C}worldmap/regions/rgLayers';`, `export { learnerModel } from '${C}worldmap/learnerTowers';`, `export { effectiveWorldFor } from '${C}worldmap/wmReview';`, `export { lastPausedPath, pathPausedAt } from '${C}worldmap/pausedPath';`, `export { labTasksIn } from '${C}worldmap/labTasks';`, `export { fadingRegions, knownRegions, leafRegions } from '${C}learnNext/regionsNow';`, `export { factsStepOf, factsElse } from '${C}learnNext/factsNext';`, `export { factsWords } from '${C}learnNext/nextWords';`, `export { EPISODE_POSITION } from '${C}layers/layers';`, `export { episodesOf } from '${C}episode/episodeLib';`, `export { baseWorldOf } from '${C}learnHere/towerStates';`,
  `export * as model from '${C}worldmap/model';`, `export { flowFactsOf, flowRefsOf } from '${C}flowFacts';`, `export { mergePosition } from '${C}learn';`, `export { openTaskTowers } from '${C}lesson/assignments';`,
  `export { cogitaPath } from '${C}parts';`, `export { t } from '${app}core/i18n';`
].join('\n'));
await build({
  entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')], define: { 'import.meta.env': JSON.stringify({ DEV: false }) }, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }
});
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
const ok = (cond, name) => check(name, cond === true, true);

const NOW = Date.UTC(2026, 11, 26, 12);
const baseOf = async (options) => {
  const made = await M.memoryBase(madeUpWorld(options).doc, { libraryId: '7a3e0c1d-2b4f-4c5a-8d6e-0000000000d1', areaId: '7a3e0c1d-2b4f-4c5a-8d6e-0000000000d2' });
  if ('error' in made) throw new Error(made.error);
  return { lib: made.lib, cards: (await made.lib.cards('learn')).cards };
};
const learnerOf = (answers, more = {}) => ({ holder: { kind: 'local' }, progress: { answers: new Map(answers.map((a) => [a.id, a])), values: {}, suspended: new Set(), runs: new Map(), positions: new Map(), ...more } });
const positions = (...list) => new Map(list.map((p) => [p.flow, { visited: [], at: NOW - 60_000, ...p }]));

const { lib, cards } = await baseOf(SMALL);
const idOf = (ref, kind = 'entity') => lib.byImportRef(ref, kind)?.id ?? lib.docs(kind).find((d) => String(d.data._ref).replace(/^@/, '') === ref).id;
const facts = (n) => learnerOf(madeUpAnswers(cards, { learner: n, seed: 3, now: NOW }));

const href = (...x) => M.cogitaPath(lib.libraryId, ...x);
const stepOf = (learner, more = {}) => M.nextOfBase(lib, cards, learner, { now: NOW, ...more });
const at = M.baseWorldOf(lib, cards);

/** The step as the map finds it: its island, its regions, its layers — the lines of `regions/MapView.tsx`. */
const data = M.mapDataOf(lib, at.world, at.lines, cards);
const homes = M.model.chapterHomes({ nodes: data.map.nodes, leafOf: data.map.leafOf, hints: data.hints, anchors: M.islandAnchors(data.layers) });
const labs = M.labTasksIn(lib);
const mapStep = (learner, more = {}) => {
  const places = learner.progress.positions;
  const { model, state } = M.learnerModel(lib, { world: at.world, lines: at.lines, map: data.map, core: [] }, cards, learner, M.effectiveWorldFor(lib, learner), NOW);
  const conquered = (id) => state.towers.get(id)?.conquered === true;
  const layers = M.layersOf({ ...data.layerInput, conquered, storyAt: (id) => { const ep = data.episodeIns.get(id); return ep === undefined ? undefined : M.storyPositionOf(ep, places.get(M.EPISODE_POSITION(id))); } });
  const labStages = M.model.labStagesFor({ labs, position: (k) => places.get(k), values: learner.progress.values }).stages;
  const chapters = M.model.chaptersOf({
    world: model, conquered, stories: layers.stories.map((x) => ({ id: x.id, ...(x.question === undefined ? {} : { question: x.question }), parts: x.parts, ...(x.progress === undefined ? {} : { progress: x.progress }) })),
    labs: layers.labs.map((l) => ({ id: l.id, stage: labStages.get(l.id) ?? 0 })), home: homes, questionOf: (k) => data.map.nodes.get(k)?.question, values: learner.progress.values
  });
  return M.model.nextStepOf(M.model.nextStepInputOf({
    mdl: { world: model, state, now: state.now, training: () => null }, chapters, stories: layers.stories, labs: layers.labs, labStages,
    path: M.lastPausedPath({ lines: at.lines, flows: at.input.flows, positions: places, won: conquered }), fadingDay: 0, goal: M.goalOf(lib.libraryId, places), at: null, ...more
  }));
};
/* The order in which a region is learned needs the ranks of the map; which tower of the step comes first is checked in `app-wm-chapters-check`. */
const bare = (x) => { if (x === null) return null; const { tower, ...rest } = x; return rest; };

console.log('N1 the same step with and without the map');
check('N1 the same regions, the same homes of stories and laboratories', (() => { const r = stepOf(facts(0)); return [[...r.still.map.nodes.keys()].sort(), [...r.still.homes].sort()]; })(), [[...data.map.nodes.keys()].sort(), [...homes].sort()]);
const kinds = [];
for (let n = 0; n < 5; n += 1) {
  const mine = stepOf(facts(n));
  kinds.push(mine.step?.kind ?? 'none');
  check(`N1 learner ${n}: ${mine.step?.kind ?? 'nothing left'}`, bare(mine.step), bare(mapStep(facts(n))));
}
ok(new Set(kinds).size >= 3, `N1 the five learners get different kinds (${kinds.join(', ')})`);

console.log('N2 a path left in the middle');
const flowOf = (section) => at.input.flows.find((f) => f.id === section.line);
const outer = (step) => step.split('/')[0];
const paths = [...at.lines.sections.values()].filter((x) => at.world.places.has(x.to) && new Set(x.steps.map(outer)).size > 1);
ok(paths.length > 2, 'N2 the world has paths of several steps');
const [p1, p2] = paths;
const middle = (x) => { const first = outer(x.start?.step ?? x.steps[0]); return x.steps.map(outer).find((k) => k !== first); };
const withPath = (list, base = facts(0)) => learnerOf([...base.progress.answers.values()], { positions: positions(...list) });
const paused1 = { flow: p1.line, step: middle(p1), at: NOW - 5000 };
const paused2 = { flow: p2.line, step: middle(p2), at: NOW - 9000 };
check('N2 the one left last', stepOf(withPath([paused1, paused2])).step, { kind: 'resume', what: 'path', id: p1.id });
check('N2 the other, when it was left later', stepOf(withPath([paused1, { ...paused2, at: NOW - 100 }])).step, { kind: 'resume', what: 'path', id: p2.id });
check('N2 the same on the map', mapStep(withPath([paused1, paused2])), { kind: 'resume', what: 'path', id: p1.id });
ok(stepOf(withPath([{ ...paused1, step: outer(p1.start?.step ?? p1.steps[0]) }])).path === null, 'N2 not at its first step');
ok(stepOf(withPath([{ ...paused1, done: true, visited: [...new Set(p1.steps.map(outer))] }])).path === null, 'N2 not once it is travelled');
ok(stepOf(withPath([paused1], facts(4))).path === null, 'N2 not when its tower is won');
const stories = stepOf(facts(0)).layers.stories;
const story = stories.find((x) => x.parts.length > 1) ?? stories[0];
const ep = M.episodesOf(lib).find((e) => e.id === story.id);
const lab = labs[0];
ok(stories.length > 0 && lab !== undefined && ep !== undefined, 'N2 the world has a story and a laboratory');
{
  const order = M.model.nextStepInputOf({
    ...{ mdl: { world: stepOf(facts(0)).model, state: stepOf(facts(0)).state, now: NOW, training: () => null }, chapters: stepOf(facts(0)).chapters, fadingDay: 0 },
    stories: [{ id: 'told', progress: { partsDone: 1, done: false, at: 'two' } }], labs: [{ id: 'lab' }], labStages: new Map([['lab', 3]]), path: p1.id
  });
  check('N2 first the story', M.model.nextStepOf(order), { kind: 'resume', what: 'story', id: 'told', part: 'two' });
  check('N2 then the path', M.model.nextStepOf({ ...order, begun: { ...order.begun, stories: [] } }), { kind: 'resume', what: 'path', id: p1.id });
  check('N2 then the laboratory', M.model.nextStepOf({ ...order, begun: { ...order.begun, stories: [], path: null } }), { kind: 'resume', what: 'lab', id: 'lab' });
}

console.log('N3 the goal');
const kept = [];
const keeper = { keepPosition: async (p) => { kept.push(p); } };
const goalPlace = async (goal) => { await M.keepGoal(keeper, lib.libraryId, goal); return kept[kept.length - 1]; };
const leaves = M.leafRegions(stepOf(facts(0)));
const far = leaves[leaves.length - 1];
const withGoal = async (goal, base = facts(0), more = []) => learnerOf([...base.progress.answers.values()], { positions: positions(await goalPlace(goal), ...more) });
ok(stepOf(facts(0)).step.kind === 'choose' || leaves.length < 2, 'N3 without a goal: choose');
{
  const r = stepOf(await withGoal({ kind: 'region', id: far }));
  ok(r.step.kind === 'chapter' && r.step.region === far, 'N3 a region: its chapter');
  const tower = r.model.regions.get(far).towers[0];
  const t = stepOf(await withGoal({ kind: 'tower', id: tower }));
  ok(t.step.kind === 'chapter' && t.step.region === far, 'N3 a tower: the chapter of its region');
  check('N3 the same on the map', bare(mapStep(await withGoal({ kind: 'region', id: far }))), bare(r.step));
  const here = mapStep(await withGoal({ kind: 'region', id: far }), { at: leaves[0] });
  ok(here.kind === 'chapter' && here.region === leaves[0], 'N3 on the map the region one is in comes first');
}
{
  const s1 = stepOf(await withGoal({ kind: 'story', id: story.id }, facts(4)));
  check('N3 a story, not begun', [s1.step.kind, s1.step.what, s1.step.id], ['resume', 'story', story.id]);
  const done = stepOf(await withGoal({ kind: 'story', id: story.id }, facts(0), [{ flow: M.EPISODE_POSITION(story.id), step: '', done: true, visited: [] }]));
  ok(!(done.step?.kind === 'resume' && done.step.id === story.id), 'N3 a finished story is no goal any more');
  check('N3 let go of', M.goalOf(lib.libraryId, positions(await goalPlace(null))), null);
  const place = await goalPlace({ kind: 'story', id: story.id });
  check('N3 kept as a place of the learner', [place.flow, place.step], [M.GOAL_POSITION(lib.libraryId), `story:${story.id}`]);
  ok([...lib.docs('episode'), ...lib.docs('flow')].every((d) => d.id !== place.flow && M.EPISODE_POSITION(d.id) !== place.flow), 'N3 it is the place of no story and no flow');
  ok(M.goalOf('another-base', positions(place)) === null, 'N3 it belongs to this base only');
}

console.log('N3b closed things, stories left halfway');
{
  /* A learner with a goal that is closed: the tower that leads to it, and why. */
  const goal = await withGoal({ kind: 'story', id: story.id });
  const r = stepOf(goal);
  const missing = r.layers.stories.find((x) => x.id === story.id).missing;
  const below = (id) => [id, ...(r.model.towers.get(id)?.needs ?? []).flatMap(below)];
  ok(missing.length > 0 && r.step.opens === story.id && missing.flatMap(below).includes(r.step.tower), 'N3b the goal is a closed story: a tower that leads to it');
  check('N3b the same on the map', mapStep(goal), r.step);
  for (const n of [0, 1, 2, 3, 4]) {
    const x = stepOf(facts(n), { fadingDay: M.model.offerDayOf(NOW) });
    const named = x.step?.what === 'story' ? x.step.id : x.step?.step?.story;
    const closed = M.model.closedOf({ mdl: { world: x.model, state: x.state }, stories: x.layers.stories, labs: x.layers.labs, labStages: x.labStages });
    ok(named === undefined || !closed.has(named), `N3b learner ${n}: the step is no closed story (${closed.size} closed)`);
  }
  check('N3b in words: for what, and the tower', (() => { const w = M.nextWords(r, { baseName: 'Made up', t: M.t, href }); return [w.what, w.say.includes(r.still.data.docName.get(story.id)), w.href.includes(encodeURIComponent(r.step.tower))]; })(), ['tower', true, true]);
  const waits = M.nextWords({ ...r, step: { kind: 'chapter', region: leaves[0], step: { kind: 'question', state: 'now' }, waits: story.id } }, { baseName: 'Made up', t: M.t, href });
  check('N3b closed, and nothing here opens it: named, its region shown', [waits.what, waits.say.includes(r.still.data.docName.get(story.id)), M.goOf(waits.href)], ['region', true, { what: 'region', id: leaves[0] }]);
}
{
  /* Two stories open to everybody: one of parts, one on a flow. */
  const doc = structuredClone(madeUpWorld(SMALL).doc);
  const steps = [0, 1, 2, 3].map((k) => ({ id: `w${k}`, type: 'show', config: { of: `@mu/t${k}/s0` } }));
  doc.flows.push({ ref: '@mu/told', name: 'Told', use: 'episode', graph: { nodes: [...steps, { id: 'end', type: 'end', config: {} }], edges: steps.map((x, k) => ({ id: `e${k}`, from: x.id, out: 'next', to: k < 3 ? `w${k + 1}` : 'end' })) } });
  const told = { ...doc.episodes[0], needs: [] };
  doc.episodes = [told, { ref: '@mu/walked', name: 'Walked', kind: 'story', needs: [], introduces: ['@mu/t0', '@mu/t1'], flow: '@mu/told' }];
  const made = await M.memoryBase(doc, { libraryId: '7a3e0c1d-2b4f-4c5a-8d6e-0000000000d5', areaId: '7a3e0c1d-2b4f-4c5a-8d6e-0000000000d2' });
  if ('error' in made) throw new Error(made.error);
  const two = made.lib, twoCards = (await two.cards('learn')).cards;
  const [parts, walked] = ['Story 1', 'Walked'].map((name) => M.episodesOf(two).find((e) => e.name.startsWith(name)));
  const at2 = (...list) => M.nextOfBase(two, twoCards, learnerOf([], { positions: positions(...list) }), { now: NOW });
  const inWalk = { flow: M.EPISODE_POSITION(walked.id), step: 'w2@7', visited: ['w0', 'w1', 'w2'] };
  const inParts = (step, at) => ({ flow: M.EPISODE_POSITION(parts.id), step, visited: [], at });
  check('N3b a story on a flow, left halfway, goes on', at2(inWalk).step, { kind: 'resume', what: 'story', id: walked.id, part: 'w2' });
  ok(at2({ ...inWalk, step: 'w0@0', visited: ['w0'] }).step.kind !== 'resume', 'N3b … only opened: not begun');
  ok(at2({ ...inWalk, done: true }).step.what !== 'story', 'N3b … finished: not again');
  check('N3b of two stories the one left last', [at2(inWalk, inParts('s2@4', NOW - 9e6)).step.id, at2(inWalk, inParts('s2@4', NOW - 1)).step.id], [walked.id, parts.id]);
  /* Heard up to its ending (the last part waits for the towers of its region): the towers, not "go on listening". */
  const end = `s${parts.segments.length}`, before = `s${parts.segments.length - 1}`;
  const alone = await M.memoryBase({ ...doc, episodes: [told], flows: doc.flows.slice(0, -1) }, { libraryId: '7a3e0c1d-2b4f-4c5a-8d6e-0000000000d6', areaId: '7a3e0c1d-2b4f-4c5a-8d6e-0000000000d2' });
  if ('error' in alone) throw new Error(alone.error);
  const only = M.episodesOf(alone.lib)[0];
  const waiting = M.nextOfBase(alone.lib, (await alone.lib.cards('learn')).cards, learnerOf([], { positions: positions({ flow: M.EPISODE_POSITION(only.id), step: `${before}@end`, visited: [], at: NOW - 1 }) }), { now: NOW });
  check('N3b before the ending that waits: its towers', [waiting.layers.stories[0].progress.at, waiting.step.kind, waiting.step.step?.kind], [end, 'chapter', 'towers']);
}
{
  /* "Choose something else" in a base of facts: the first list that is not empty for this person (a story told only in a lesson is not theirs). */
  const doc = madeUpWorld(SMALL).doc;
  const flow = (use) => ({ ref: `@mu/f-${use}`, name: use, use, graph: { nodes: [{ id: 'end', type: 'end', config: {} }], edges: [] } });
  const story = (use) => ({ ref: `@mu/s-${use}`, name: use, kind: 'story', needs: [], introduces: ['@mu/t0'], flow: `@mu/f-${use}` });
  const elseOf = async (flows, episodes) => {
    const made = await M.memoryBase({ ...doc, flows: flows.map(flow), episodes: episodes.map(story) }, { libraryId: '7a3e0c1d-2b4f-4c5a-8d6e-0000000000d7', areaId: '7a3e0c1d-2b4f-4c5a-8d6e-0000000000d2' });
    if ('error' in made) throw new Error(made.error);
    return [M.factsElse(made.lib, false), M.factsElse(made.lib, true)];
  };
  check('N3c something else: [alone, teaching]', [await elseOf(['lesson'], ['lesson']), await elseOf(['self'], ['self']), await elseOf(['self'], []), await elseOf([], [])],
    [['nauka', 'odcinki'], ['odcinki', 'nauka'], ['przebiegi', 'nauka'], ['nauka', 'nauka']]);
}

console.log('N4 words and an address');
const steps = (() => {
  const r = stepOf(facts(0));
  const tower = r.model.order[0], region = leaves[0];
  const chapter = (step, more = {}) => ({ kind: 'chapter', region, step, ...more });
  return [
    ['a task of the teacher', { kind: 'teacher', tower }, 'tower'], ['a story goes on', { kind: 'resume', what: 'story', id: story.id }, 'story'], ['a laboratory goes on', { kind: 'resume', what: 'lab', id: lab.id }, 'lab'],
    ['a path goes on', { kind: 'resume', what: 'path', id: p1.id }, 'path'], ['fading', { kind: 'fading', region, towers: [tower] }, 'review'], ['choose', { kind: 'choose', regions: leaves.slice(0, 2) }, 'choose'],
    ['a tower', chapter({ kind: 'towers', state: 'now', towers: [tower] }, { tower }), 'tower'], ['a region of towers', chapter({ kind: 'towers', state: 'now' }), 'region'],
    ['the question of a story', chapter({ kind: 'question', state: 'now', story: story.id }), 'story'], ['the answer of a story', chapter({ kind: 'answer', state: 'now', story: story.id }), 'story'],
    ['a laboratory', chapter({ kind: 'lab', state: 'now', lab: lab.id }), 'lab'], ['nothing left', null, 'done']
  ].map(([name, step, what]) => [name, { ...r, step }, what]);
})();
const factsSteps = [{ kind: 'due', count: 3 }, { kind: 'none' }, { kind: 'story', id: 'x', name: 'A', begun: true }, { kind: 'flow', id: 'y', name: '', begun: false }];
const bad = (w) => [w.say, w.button].some((x) => typeof x !== 'string' || x.trim() === '' || /cogita[A-Z]|\{|undefined/.test(x));
const said = {};
for (const lang of ['en', 'de', 'pl']) {
  await useLocale(lang);
  const all = steps.map(([, next]) => M.nextWords(next, { baseName: 'Made up', t: M.t, href }));
  const more = factsSteps.map((x) => M.factsWords(x, { t: M.t, href }));
  check(`N4 ${lang}: every kind has a sentence and a button`, [...all, ...more].filter(bad), []);
  check(`N4 ${lang}: what it is`, all.map((w) => w.what), steps.map(([, , what]) => what));
  said[lang] = [...all, ...more].map((w) => w.say);
}
ok(said.en.every((x, i) => x !== said.de[i] && x !== said.pl[i]), 'N4 the three languages say it in their own words');
await useLocale('en');
{
  const w = steps.map(([, next]) => M.nextWords(next, { baseName: 'Made up', t: M.t, href }).href);
  const tower = steps[0][1].step.tower;
  ok(w[0].includes(`swiat/`) && w[0].includes(encodeURIComponent(tower)), 'N4 a tower: its lasting address in the world');
  check('N4 a story, a laboratory', [w[1], w[2]], [href('odcinki', story.id), href('arkusze', lab.id)]);
  check('N4 a path and a round: a task for the map', [M.goOf(w[3]), M.goOf(w[4])], [{ what: 'path', id: p1.id }, { what: 'review', id: leaves[0] }]);
  check('N4 choose: the entrance; nothing left: the whole map, open', [w[5], M.withoutGo(w[11]), M.goOf(w[11])], [href('swiat'), href('swiat'), { what: 'region', id: M.model.ROOT }]);
  check('N4 choose: the regions with their names', M.nextWords(steps[5][1], { baseName: 'Made up', t: M.t, href }).regions.every((r) => r.name !== '' && r.name !== r.key), true);
}

console.log('N4b a class task to repeat');
{
  const due = new Map();
  const kind = { won: null, lost: null };
  for (const n of [0, 1, 2, 3, 4]) {
    const x = stepOf(facts(n), { tasks: (w) => { due.set(n, new Map([...at.world.places.keys()].map((id) => [id, w.due(id)]))); return null; } });
    const of = due.get(n);
    ok([...of].every(([id, c]) => c === 0 || x.state.towers.get(id)?.conquered === true), `N4b learner ${n}: nothing to repeat at a tower that is not won`);
    ok([...of].every(([id, c]) => c <= (x.model.towers.get(id)?.groups.length ?? 0)), `N4b learner ${n}: a group of variants counts once`);
    for (const [id, c] of of) {
      const st = x.state.towers.get(id);
      if (c > 0) kind.won ??= [n, id];
      if (st?.conquered !== true && x.model.towers.get(id)?.groups.some((g) => x.state.groups.get(g)?.answered)) kind.lost ??= [n, id];
    }
  }
  /* A task "repeat this tower", given before everything the learner answered. */
  const asked = ([n, id]) => {
    let open = null;
    const step = stepOf(facts(n), { tasks: ({ conquered, due: d }) => (open = M.openTaskTowers([{ sessionId: 's', title: '', name: '', target: { kind: 'review', id }, at: 0, until: null }], { conquered, due: d, flowDone: () => false, answeredSince: () => true }, NOW)) }).step;
    return [[...open], step?.kind === 'teacher'];
  };
  ok(kind.won !== null && kind.lost !== null, 'N4b both cases are in the made-up learners');
  check('N4b at a won tower with something due the task is open (the round of what fades is the step, as on the map)', asked(kind.won), [[kind.won[1]], false]);
  check('N4b at a tower that is not won it is done once it was tried: nobody is held there', asked(kind.lost), [[], false]);
}

console.log('N5 the task in the address');
{
  const go = { what: 'review', id: 'h:0/ä &?=#' };
  const h = M.withGo('#/workspace/learn/b/swiat/v?z=abc', go);
  check('N5 written and read', M.goOf(h), go);
  check('N5 taken out: everything else stays', M.withoutGo(h), '#/workspace/learn/b/swiat/v?z=abc');
  check('N5 another task replaces it', M.goOf(M.withGo(h, { what: 'path', id: 'x' })), { what: 'path', id: 'x' });
  check('N5 without a query before', M.withoutGo(M.withGo('#/a', go)), '#/a');
  check('N5 none, or an unknown one', [M.goOf('#/a'), M.goOf('#/a?go=dance:1'), M.goOf('#/a?go=review:')], [null, null, null]);
}

console.log('N6 the regions as a list');
{
  const r = stepOf(facts(3));
  const list = M.fadingRegions(r);
  check('N6 the first fading region is the one the step names', list[0]?.key ?? null, r.step?.kind === 'fading' ? r.step.region : list[0]?.key ?? null);
  ok(list.length > 0, 'N6 somebody who learned long ago has regions that fade');
  for (const n of [0, 2, 4]) {
    const x = stepOf(facts(n));
    const lines = M.knownRegions(x);
    check(`N6 learner ${n}: three numbers for each region, every question once`, lines.map((l) => l.firm + l.due + l.unknown), lines.map((l) => new Set(x.model.regions.get(l.key).towers.flatMap((id) => x.model.towers.get(id).groups)).size));
    if (n === 0) ok(lines.every((l) => l.firm + l.due === 0), 'N6 nothing answered: nothing known');
    if (n === 4) ok(lines.every((l) => l.unknown === 0), 'N6 everything learned: nothing unknown');
  }
}

console.log('N6b won today');
{
  /* The learner lost, answered on the path and won a moment later: such a tower is held only for a short time and warns at once. */
  const towers = stepOf(facts(0)).model.towers;
  const first = [...at.world.order].find((id) => towers.get(id).needs.length === 0 && towers.get(id).groups.length > 0);
  const keys = [...new Set(at.world.places.get(first).cards)];
  const say = (k, correctness, ago, via) => ({ id: `f${ago}-${k}`, key: k, question: k, direction: '', fingerprint: '', at: NOW - ago, correctness, via });
  const L = learnerOf(keys.flatMap((k) => [say(k, 0, 22_000, 'challenge:a'), say(k, 1, 9000, 'a path'), say(k, 1, 500, 'challenge:b')]));
  const today = stepOf(L);
  check('N6b lost, then won: it warns, but the next step leads on', [today.state.towers.get(first)?.conquered, today.state.towers.get(first)?.warns, today.step?.kind === 'fading'], [true, true, false]);
  check('N6b the map says the same', bare(today.step), bare(mapStep(L)));
}

console.log('N7 time, with 600 towers and 6 000 questions');
{
  const big = await baseOf(LARGE);
  const L = learnerOf(madeUpAnswers(big.cards, { learner: 2, seed: 3, now: NOW }));
  const took = (run) => { const t0 = performance.now(); run(); return Math.round(performance.now() - t0); };
  const first = took(() => M.nextOfBase(big.lib, big.cards, L, { now: NOW }));
  const other = took(() => M.nextOfBase(big.lib, big.cards, learnerOf([...L.progress.answers.values()]), { now: NOW }));
  const again = took(() => M.nextOfBase(big.lib, big.cards, L, { now: NOW }));
  console.log(`     first ${first} ms (the world is read once, shared with the map), another learner ${other} ms, again ${again} ms`);
  ok(first < 20_000 && again < 2_000, 'N7 within a generous limit (the machine may be busy)');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
