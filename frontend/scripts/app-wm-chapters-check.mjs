/**
 * 2026-12-24 — A REGION IS A CHAPTER, AND THE ONE NEXT STEP (documentation/world-map/MAP-USE-ORDER.md §6, §7, §8.1), on small
 * synthetic worlds only (invented names):
 *   1. steps in the order question → towers → lab → answer, only those that exist: a world without stories, one without labs, one
 *      without mapHints (grouping by the hub rule, labs included), a one-part story (question only), three nested levels (a region
 *      of regions is conquered when its parts are, plus its own story); a region with nothing in it has no steps and is never conquered
 *   2. done / now / later; `fresh` only at the moment of conquest; a stored conquest survives later fading; `chapterWrites` additive
 *   3. the question: mapHints first, then the chapter story's, else none; `mapHints.regions[].question` read, checked, carried to the map
 *   4. §8.1: the ending of the chapter's story waits for the towers and the lab, never for another story, never once reached
 *   6. closed things (2026-12-26): a story or a laboratory that cannot be begun is never the step — the way that opens it, or the next open thing
 *   5. the next step: rules 1–5 in order, `fadingOffered` skips rule 3, the choice holds 2–3 regions, null only when nothing is left
 *
 *   node scripts/app-wm-chapters-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-chapters-'));
const WM = resolve('src/app/cogita/worldmap');
const entry = `
export * as C from './model/chapters';
export * as N from './model/nextStep';
export { buildModelWorld, ROOT } from './model/world';
export * as H from './regions/rgHints';
export { WORLD_HUB } from './regions/rgHubs';
export { regionMapOf } from './regions/rgBuild';
`;
await build({
  stdin: { contents: entry, resolveDir: WM, loader: 'ts', sourcefile: 'chapters-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'x.js'), logLevel: 'error', loader: { '.css': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const X = await import(pathToFileURL(join(workspace, 'x.js')).href);
await rm(workspace, { recursive: true, force: true });
const { C, N, H, ROOT, WORLD_HUB, buildModelWorld, regionMapOf } = X;

let failed = 0, passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* -- The worlds ------------------------------------------------------------------------------------------------------------- */
/*
 *   ROOT ─ A ─ A/1 ─ A/1/a  t1, t2(t1)
 *        │     │   └ A/1/b  t3(t1), t4(t3)
 *        │     └ A/2        t5(t2), t6(t5)
 *        ├ B                t7, t8(t7)
 *        ├ C                t9(t8), t10(t9)          (foundation outside: t8)
 *        └ E                (no towers at all)
 */
const T = (id, needs = []) => ({ id, needs, groups: [`g-${id}`] });
const towersIn = [T('t1'), T('t2', ['t1']), T('t3', ['t1']), T('t4', ['t3']), T('t5', ['t2']), T('t6', ['t5']), T('t7'), T('t8', ['t7']), T('t9', ['t8']), T('t10', ['t9'])];
const regionsIn = [
  { key: 'A', parent: null, towers: ['t1', 't2', 't3', 't4', 't5', 't6'] },
  { key: 'A/1', parent: 'A', towers: ['t1', 't2', 't3', 't4'] },
  { key: 'A/1/a', parent: 'A/1', towers: ['t1', 't2'] },
  { key: 'A/1/b', parent: 'A/1', towers: ['t3', 't4'] },
  { key: 'A/2', parent: 'A', towers: ['t5', 't6'] },
  { key: 'B', parent: null, towers: ['t7', 't8'] },
  { key: 'C', parent: null, towers: ['t9', 't10'] },
  { key: 'E', parent: null, towers: [] }
];
const world = buildModelWorld({ towers: towersIn, regions: regionsIn, cardGroup: new Map() });

/** A learner state as the model reads it (only what the chapters and the next step read). */
/** `faded`: won once and fallen; `warns`: won, but it will fall when nothing is repeated (2026-12-26, `towers.ts`). */
function stateOf(w, { won = [], met = [], faded = [], warns = [] } = {}) {
  const towers = new Map();
  for (const id of w.order) {
    const v = warns.includes(id), c = v || won.includes(id), f = !c && faded.includes(id);
    towers.set(id, { id, phase: c ? 'won' : f ? 'fallen' : 'never', conquered: c, met: c || f || met.includes(id), faded: f, warns: v, level: c ? 1 : 0, warnsAt: null, fallsAt: null, wonAt: null });
  }
  const regions = new Map();
  for (const r of w.regions.values()) {
    const ts = r.towers.map((id) => towers.get(id));
    regions.set(r.key, { key: r.key, conqueredTowers: ts.filter((t) => t.conquered).length, metTowers: ts.filter((t) => t.met && !t.conquered).length, fadedTowers: ts.filter((t) => t.faded).length });
  }
  return { now: 1e12, towers, regions };
}

/* Grouping: three-level hint-free nodes as the map gives them. */
const nodes = new Map(regionsIn.map((r) => [r.key, { parent: r.parent }]));
const leafOf = new Map([['t1', 'A/1/a'], ['t2', 'A/1/a'], ['t3', 'A/1/b'], ['t4', 'A/1/b'], ['t5', 'A/2'], ['t6', 'A/2'], ['t7', 'B'], ['t8', 'B'], ['t9', 'C'], ['t10', 'C']]);
const anchors = [
  { id: 'story-a', kind: 'story', towers: ['t1', 't3', 't5'] },         // across A: the lowest region holding all → A
  { id: 'story-b', kind: 'story', towers: ['t7', 't8'] },                // B
  { id: 'story-z', kind: 'story', towers: [] },                          // nothing: the world
  { id: 'lab-a', kind: 'lab', towers: ['t1', 't2'], core: ['t2'] },     // A/1/a
  { id: 'lab-pin', kind: 'lab', towers: ['t1'], at: 't6', pinned: true } // pinned at t6 → A/2
];
const home = C.chapterHomes({ nodes, leafOf, hints: H.NO_HINTS, anchors });
check('grouping without mapHints: stories and labs by the hub rule, labs included, the world hub is the world', [...home].sort(), [['lab-a', 'A/1/a'], ['lab-pin', 'A/2'], ['story-a', 'A'], ['story-b', 'B'], ['story-z', ROOT]].sort());
{
  const hints = H.readMapHints({ regions: [{ name: 'A', towers: ['t1'], hub: { things: ['story-b', 'lab-a'] } }] });
  const hn = new Map([['h:0', { parent: null }]]);
  const h2 = C.chapterHomes({ nodes: hn, leafOf: new Map([['t1', 'h:0']]), hints, anchors });
  check('grouping: regions[].hub.things wins (stories and labs), listed first in its order', [...h2].slice(0, 2), [['story-b', 'h:0'], ['lab-a', 'h:0']]);
  check('grouping: a world without regions → everything in the world', [...C.chapterHomes({ nodes: new Map(), leafOf: new Map(), hints: H.NO_HINTS, anchors })].every(([, k]) => k === ROOT), true);
}

const stories = (progress = {}) => [
  { id: 'story-a', question: 'Where does the river go?', parts: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }], ...(progress['story-a'] ? { progress: progress['story-a'] } : {}) },
  { id: 'story-b', parts: [{ id: 'b1' }], ...(progress['story-b'] ? { progress: progress['story-b'] } : {}) },
  { id: 'story-z', parts: [] }
];
const labs = (stage = 0, pin = stage) => [{ id: 'lab-a', stage }, { id: 'lab-pin', stage: pin }];
const chaptersFor = ({ won = [], progress = {}, stage = 0, values, questionOf, noStories = false, noLabs = false } = {}) => C.chaptersOf({
  world, conquered: (t) => won.includes(t), stories: noStories ? [] : stories(progress), labs: noLabs ? [] : labs(stage), home,
  ...(questionOf === undefined ? {} : { questionOf }), ...(values === undefined ? {} : { values })
});
const shape = (ch) => ch.steps.map((s) => `${s.kind}:${s.state}`);

/* -- 1. Steps ---------------------------------------------------------------------------------------------------------------- */
{
  const ch = chaptersFor();
  check('A (region of regions, a 3-part story): question, towers, answer — its lab-less own steps', shape(ch.get('A')), ['question:now', 'towers:later', 'answer:later']);
  check('A: the towers step names the child regions not conquered', ch.get('A').steps[1].parts, ['A/1', 'A/2']);
  check('A/1/a (leaf with a lab): towers, lab', shape(ch.get('A/1/a')), ['towers:now', 'lab:later']);
  check('A/1/a: no core in a two-tower region → its top (t2)', [ch.get('A/1/a').targets, ch.get('A/1/a').steps[0].towers], [['t2'], ['t2']]);
  check('B (one-part story): question only, no answer step', shape(ch.get('B')), ['question:now', 'towers:later']);
  check('C (towers alone): a complete chapter of one step', shape(ch.get('C')), ['towers:now']);
  check('C: its foundation t8 stands outside and is not conquered → pale', ch.get('C').foundationsMissing, true);
  check('E (nothing in it): no steps, never conquered', [shape(ch.get('E')), ch.get('E').conquered, ch.get('E').done], [[], false, false]);
  check('the world: a story with no parts → the question only; its towers step = the top regions with steps (E left out)', [shape(ch.get(ROOT)), ch.get(ROOT).steps[1].parts], [['question:now', 'towers:later'], ['A', 'B', 'C']]);
  const ns = chaptersFor({ noStories: true });
  check('a world without stories: no question / answer steps anywhere', [...ns.values()].some((c) => c.steps.some((s) => s.kind === 'question' || s.kind === 'answer')), false);
  const nl = chaptersFor({ noLabs: true });
  check('a world without labs: A/1/a is towers alone', shape(nl.get('A/1/a')), ['towers:now']);
}

/* -- 2. Done, conquered, fresh, stored ---------------------------------------------------------------------------------------- */
{
  let ch = chaptersFor({ won: ['t1', 't2'] });
  check('A/1/a: towers done, lab now', shape(ch.get('A/1/a')), ['towers:done', 'lab:now']);
  check('the lab step names the lab nearest to stage 10', ch.get('A/1/a').steps[1].lab, 'lab-a');
  ch = chaptersFor({ won: ['t1', 't2'], stage: 10 });
  check('A/1/a with the lab at stage 10: done, conquered, fresh', [ch.get('A/1/a').done, ch.get('A/1/a').conquered, ch.get('A/1/a').fresh], [true, true, true]);
  const w = C.chapterWrites(ch, {}, 1_700_000_000_000);
  check('chapterWrites: the fresh chapter only, the moment as value', w, { [C.CHAPTER_KEY('A/1/a')]: 1_700_000_000_000 });
  const values = { ...w };
  check('chapterWrites: nothing again once stored (never lowered, never removed)', C.chapterWrites(chaptersFor({ won: ['t1', 't2'], stage: 10, values }), values, 1_800_000_000_000), {});
  const later = chaptersFor({ won: ['t1'], stage: 10, values });
  check('fading later (t2 lost): still conquered, not fresh, the towers step shows now', [later.get('A/1/a').conquered, later.get('A/1/a').fresh, shape(later.get('A/1/a'))], [true, false, ['towers:now', 'lab:done']]);
  check('… and its parent counts it as conquered', later.get('A/1').steps[0].parts, ['A/1/b']);
  /* Three levels up: A/1/a (stored) + A/1/b + A/2 conquered → A's towers step done; A waits for its story. */
  const up = chaptersFor({ won: ['t1', 't3', 't4', 't5', 't6'], stage: 10, values, progress: { 'story-a': { partsDone: 1, partsTotal: 3, done: false } } });
  check('three levels: A/1 conquered through its parts', up.get('A/1').conquered, true);
  check('three levels: A — question done, towers done, the answer now', shape(up.get('A')), ['question:done', 'towers:done', 'answer:now']);
  const all = chaptersFor({ won: ['t1', 't3', 't4', 't5', 't6'], stage: 10, values, progress: { 'story-a': { partsDone: 3, partsTotal: 3, done: true } } });
  check('three levels: A conquered once its story is done', [all.get('A').done, all.get('A').fresh], [true, true]);
  check('a one-part story is done only when finished', shape(chaptersFor({ progress: { 'story-b': { partsDone: 0, partsTotal: 1, done: false } } }).get('B'))[0], 'question:now');
}

/* -- 3. The question --------------------------------------------------------------------------------------------------------- */
{
  check('question: the chapter story\'s, when mapHints say none', chaptersFor().get('A').question, 'Where does the river go?');
  check('question: mapHints first', chaptersFor({ questionOf: (k) => (k === 'A' ? 'What feeds the sea?' : undefined) }).get('A').question, 'What feeds the sea?');
  check('question: none at all → absent, never invented', [chaptersFor().get('C').question, chaptersFor().get('B').question], [undefined, undefined]);
  const hints = H.readMapHints({ regions: [{ name: 'North', question: '  Why is it cold?  ', towers: ['t1'], regions: [{ name: 'Deep', question: 'x'.repeat(250), towers: ['t2'] }] }] });
  check('mapHints.regions[].question: read trimmed, nested, at most 200 characters', [hints.regions[0].question, hints.regions[0].regions[0].question.length], ['Why is it cold?', 200]);
  const rgTowers = ['n1', 'n2', 'n3', 's1', 's2', 's3'].map((id, i) => ({ id, label: id, needs: i % 3 === 0 ? [] : [['n1', 'n2', 'n3', 's1', 's2', 's3'][i - 1]], depth: i % 3, areas: [] }));
  const rgMap = regionMapOf({ towers: rgTowers, areaLabel: (a) => a, hints: H.readMapHints({ regions: [{ name: 'North', question: 'Why is it cold?', towers: ['n1', 'n2', 'n3'] }, { name: 'South', towers: ['s1', 's2', 's3'] }] }) });
  check('the map carries the question onto its hint region (RgRegion.question), none where the author gave none', [...rgMap.nodes.values()].map((r) => [r.name, r.question ?? null]), [['North', 'Why is it cold?'], ['South', null]]);
  check('mapHints.regions[].question: absent stays absent', 'question' in H.readMapHints({ regions: [{ name: 'N', towers: ['t1'] }] }).regions[0], false);
  check('mapHints.regions[].question: a known key (no unknownKey), a bad value reported', H.mapHintsProblems({ regions: [{ name: 'N', question: 'Q?', towers: ['t1'] }, { name: 'M', question: 3, towers: ['t2'] }] }).map((p) => `${p.kind}:${p.key}:${p.where}`), ['badValue:question:mapHints.regions[1]']);
}

/* -- 4. §8.1 — the ending waits ---------------------------------------------------------------------------------------------- */
{
  const begun = { 'story-a': { partsDone: 2, partsTotal: 3, done: false } };
  const ch = chaptersFor({ won: ['t1', 't2'], progress: begun });
  check('the ending waits for the towers of its region (the child regions not conquered)', C.storyEndingWaits(ch.get('A'), 'story-a'), { towers: [], parts: ['A/1', 'A/2'], lab: null });
  check('never for another story, never for a one-part story', [C.storyEndingWaits(ch.get('A'), 'story-b'), C.storyEndingWaits(ch.get('B'), 'story-b')], [null, null]);
  const leafStory = C.chaptersOf({ world, conquered: () => false, stories: [{ id: 's-leaf', parts: [{ id: 'p1' }, { id: 'p2' }] }], labs: [{ id: 'lab-a', stage: 3 }], home: new Map([['s-leaf', 'A/1/a'], ['lab-a', 'A/1/a']]) });
  check('a leaf story waits for its missing towers and its lab', C.storyEndingWaits(leafStory.get('A/1/a'), 's-leaf'), { towers: ['t2'], parts: [], lab: 'lab-a' });
  const open = chaptersFor({ won: ['t1', 't2', 't3', 't4', 't5', 't6'], stage: 10, progress: begun });
  check('towers and lab done → it opens', C.storyEndingWaits(open.get('A'), 'story-a'), null);
  check('no chapter → it does not wait', C.storyEndingWaits(undefined, 'story-a'), null);
}

/* -- 5. The next step -------------------------------------------------------------------------------------------------------- */
{
  const ns = (o = {}) => {
    const won = o.won ?? [];
    const chapters = o.chapters ?? chaptersFor({ won, ...(o.progress ? { progress: o.progress } : {}), ...(o.stage !== undefined ? { stage: o.stage } : {}), ...(o.values ? { values: o.values } : {}) });
    return N.nextStepOf({ world, state: stateOf(world, { won, met: o.met ?? [], faded: o.faded ?? [], warns: o.warns ?? [] }), now: 1e12, chapters, ...(o.tasks ? { tasks: new Set(o.tasks) } : {}), ...(o.begun ? { begun: o.begun } : {}), ...(o.fadingOffered ? { fadingOffered: true } : {}), ...(o.current !== undefined ? { current: o.current } : {}), ...(o.training ? { training: o.training } : {}) });
  };
  const everything = { tasks: ['t9', 't5'], begun: { stories: [{ id: 'story-b', part: 'b1' }], labs: [{ id: 'lab-a', stage: 4 }], path: 'flow-x' }, warns: ['t7'], current: 'A/2' };
  check('rule 1: the teacher\'s task first (first in world order)', ns(everything), { kind: 'teacher', tower: 't5' });
  check('rule 1 skips conquered task towers', ns({ ...everything, won: ['t5'], tasks: ['t5'] }).kind, 'resume');
  check('rule 2: a begun story with its next part', ns({ ...everything, tasks: undefined }), { kind: 'resume', what: 'story', id: 'story-b', part: 'b1' });
  check('rule 2: then the path being walked', ns({ ...everything, tasks: undefined, begun: { ...everything.begun, stories: [] } }), { kind: 'resume', what: 'path', id: 'flow-x' });
  check('rule 2: then a lab 0 < stage < 10', ns({ ...everything, tasks: undefined, begun: { stories: [], labs: [{ id: 'lab-a', stage: 4 }] } }), { kind: 'resume', what: 'lab', id: 'lab-a' });
  check('rule 2: a story whose next part is the waiting ending is not resumed', ns({ begun: { stories: [{ id: 'story-a', part: 'a3' }], labs: [] }, progress: { 'story-a': { partsDone: 2, partsTotal: 3, done: false } }, met: ['t1'] }).kind, 'chapter');
  const fadeOnly = { begun: { stories: [], labs: [{ id: 'lab-a', stage: 10 }] }, warns: ['t7'], current: 'A/2' };
  check('rule 3: the region with most towers that warn', ns(fadeOnly), { kind: 'fading', region: 'B', towers: ['t7'] });
  check('rule 3: most of them, not the first (one in A/2, two in B)', ns({ ...fadeOnly, warns: ['t5', 't7', 't8'] }), { kind: 'fading', region: 'B', towers: ['t7', 't8'] });
  check('rule 3: a fallen tower is no repetition — it is won again like any other (rule 4)', ns({ ...fadeOnly, warns: [], faded: ['t7'] }).kind, 'chapter');
  const offered = ns({ ...fadeOnly, fadingOffered: true, won: ['t1', 't2'] });
  check('rule 3 skipped when offered today → rule 4: the current region\'s step, the first attackable tower', [offered.kind, offered.region, offered.step.kind, offered.tower], ['chapter', 'A/2', 'towers', 't5']);
  check('rule 4: training order decides among the reachable towers', ns({ won: ['t1'], current: 'A/1/b', training: () => ['t4', 't3'] }).tower, 't3');
  check('rule 4: nothing reachable → the first missing target tower', ns({ current: 'A/1/b' }).tower, 't4');
  check('rule 4: no current → the deepest begun region not conquered', ns({ met: ['t3'] }).region, 'A/1/b');
  const desc = ns({ current: 'A', progress: { 'story-a': { partsDone: 1, partsTotal: 3, done: false } } });
  check('rule 4: a region of regions descends to its first open child, down three levels', [desc.region, desc.step.kind, desc.tower], ['A/1/a', 'towers', 't1']);
  check('rule 4: the region\'s own question comes before its parts', [ns({ current: 'A' }).region, ns({ current: 'A' }).step.kind, ns({ current: 'A' }).step.story], ['A', 'question', 'story-a']);
  const choose = ns({});
  check('rule 5: nothing begun → choose 2–3 regions, those with their foundations first (C is pale)', choose, { kind: 'choose', regions: ['A', 'B'] });
  check('rule 5: three when three stand on their foundations', ns({ chapters: chaptersFor({ won: ['t7', 't8'] }) }).regions, ['A', 'B', 'C']);
  const allWon = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10'];
  const doneAll = { 'story-a': { partsDone: 3, partsTotal: 3, done: true }, 'story-b': { partsDone: 1, partsTotal: 1, done: true } };
  const last = ns({ won: allWon, stage: 10, progress: doneAll });
  check('only the world\'s own story left → its question step, no choice', [last.kind, last.region, last.step.kind], ['chapter', ROOT, 'question']);
  const lastChapters = C.chaptersOf({ world, conquered: () => true, stories: stories(doneAll).filter((s) => s.id !== 'story-z'), labs: labs(10), home });
  check('null only when nothing at all is left', N.nextStepOf({ world, state: stateOf(world, { won: allWon }), now: 1e12, chapters: lastChapters }), null);
  const one = buildModelWorld({ towers: [T('x1'), T('x2', ['x1'])], cardGroup: new Map() });
  const oneCh = C.chaptersOf({ world: one, conquered: () => false, stories: [], labs: [], home: new Map() });
  check('a world without regions: the world is one chapter, its first tower', N.nextStepOf({ world: one, state: stateOf(one), now: 1e12, chapters: oneCh }), { kind: 'chapter', region: ROOT, step: { kind: 'towers', towers: ['x2'], state: 'now' }, tower: 'x1' });
  check('offerDayOf: one number per local day', [N.offerDayOf(Date.UTC(2026, 0, 5, 12)) === N.offerDayOf(Date.UTC(2026, 0, 5, 12) + 60_000), N.offerDayOf(Date.UTC(2026, 0, 5, 12)) + 1 === N.offerDayOf(Date.UTC(2026, 0, 6, 12))], [true, true]);
  check('FADING_OFFER_KEY per world scope', N.FADING_OFFER_KEY('w1') !== N.FADING_OFFER_KEY('w2'), true);
  check('WORLD_HUB is not a region key', WORLD_HUB !== ROOT, true);
}

/* -- 6. What is closed is never the next step (2026-12-26) ------------------------------------------------------------------------ */
{
  const step = (o) => {
    const won = o.won ?? [];
    const chapters = chaptersFor({ won, ...(o.progress ? { progress: o.progress } : {}), ...(o.stage !== undefined ? { stage: o.stage } : {}) });
    const n = N.nextStepOf({ world, state: { ...stateOf(world, { won }), options: {} }, now: 1e12, chapters, closed: new Map(Object.entries(o.closed ?? {})), ...(o.current ? { current: o.current } : {}), ...(o.toOpen ? { toOpen: o.toOpen } : {}) });
    return n === null ? null : [n.kind, n.region ?? null, n.step?.kind ?? null, n.tower ?? null, n.opens ?? null, n.waits ?? null, n.step?.story ?? n.step?.lab ?? null, n.regions ?? null];
  };
  check('open: the question of the region, as before', step({ current: 'B' }), ['chapter', 'B', 'question', null, null, null, 'story-b', null]);
  check('closed by a tower of the same region: that tower, foundations first, and for what', step({ current: 'B', closed: { 'story-b': ['t8'] } }), ['chapter', 'B', 'towers', 't7', 'story-b', null, null, null]);
  check('closed by a tower elsewhere: the region\'s own towers first (it was chosen)', step({ current: 'B', closed: { 'story-b': ['t2'] } }), ['chapter', 'B', 'towers', 't7', null, null, null, null]);
  check('… and once they are won, the way that opens it', step({ current: 'B', won: ['t7', 't8'], closed: { 'story-b': ['t2'] } }), ['chapter', 'A/1/a', 'towers', 't1', 'story-b', null, null, null]);
  check('closed by another world: the towers of the region', step({ current: 'B', closed: { 'story-b': [] } }), ['chapter', 'B', 'towers', 't7', null, null, null, null]);
  check('a closed laboratory: the tower it needs', step({ current: 'A/2', won: ['t1', 't2', 't5', 't6'], closed: { 'lab-pin': ['t4'] } }), ['chapter', 'A/1/b', 'towers', 't3', 'lab-pin', null, null, null]);
  check('nothing to do in the region: it is not offered, the others are', step({ won: ['t7', 't8'], closed: { 'story-b': [], 'story-z': [] } }).slice(-1), [['A', 'C']]);
  check('the goal is a closed story: its way comes first', step({ closed: { 'story-b': ['t8'] }, toOpen: 'story-b' }), ['chapter', 'B', 'towers', 't7', 'story-b', null, null, null]);
  const all = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10'];
  const heard = { 'story-a': { partsDone: 3, partsTotal: 3, done: true } };
  check('only closed things left that nothing here opens: named, never offered', step({ won: all, stage: 10, progress: heard, closed: { 'story-b': [], 'story-z': [] } }), ['chapter', 'B', 'question', null, null, 'story-b', null, null]);
  check('the story of a region has asked its question: that region goes on, although no tower was met', step({ progress: { 'story-b': { partsDone: 1, partsTotal: 1, done: true } } }).slice(0, 4), ['chapter', 'B', 'towers', 't7']);
  check('a story on a flow: begun is not done', [false, true].map((done) => C.chaptersOf({ world, conquered: () => false, stories: [{ id: 'f', parts: [], progress: { partsDone: 4, partsTotal: 9, done } }], labs: [], home: new Map([['f', 'B']]) }).get('B').steps[0].state), ['now', 'done']);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
