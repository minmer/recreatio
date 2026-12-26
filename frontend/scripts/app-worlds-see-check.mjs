/**
 * 2026-12-26 — WHAT THE LEARNER SEES OF A NEED IN ANOTHER WORLD (documentation/COGITA-WORLDS.md, 4c), on made-up worlds, without a service:
 *   S1 `outerSeen`: per world its name, "you have 5 of the 12 towers there", each thing with has / lacks / unknown, the way there and the way
 *      back to exactly this tower; what cannot be read leaves nothing, a raw "@name" is never shown;
 *   S2 the layers of the map: a story and a laboratory hold what they need outside (stated, by the hint, derived), the rule of the laboratory;
 *   S3 the next step without the map (`nextOfBase`): what lacks there holds a tower, a story and a laboratory up, had or unknown does not;
 *      away = to the letter the same world as one that needs nothing outside;
 *   S4 a person, the arena and the guardians never ask anything of another world; the person names it, and "Listen" waits;
 *   S5 the lock before a story of a base without the map (`storyLock.ts`), what comes next, and its goal;
 *   S6 the hooks: a "down" outside stops the import, `settings.groups` go in and out, the findings across worlds stand in the app's report
 *      and never in `worldChecks` (the AI reads that one);
 *   S7 the words in three languages, and nothing at all for "away".
 * With `--pictures`: the real page (menu, map, boxes) in a browser, phone and desktop, light and dark → `night/worlds-needs-*.png`, and the
 * way there and back with real taps.
 *
 *   node scripts/app-worlds-see-check.mjs [--pictures | --pictures=away (only the pair away / none)]
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { madeUpAnswers, madeUpWorld, withSeededIds } from './lib/madeUpWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-worlds-see-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const C = `${app}cogita/`;
await writeFile(join(workspace, 'entry.tsx'), [
  `export * from '${C}worlds/outerNeeds';`, `export { OuterWorlds, outerWhy } from '${C}worldmap/OuterNeeds';`, `export { outerFound, withOuter } from '${C}worlds/outerFound';`,
  `export { baseWorldOf as heightWorldOf, heightMapOf } from '${C}worlds/heightMap';`, `export { longId, shortId, towerIn } from '${C}worlds/heightRead';`, `export { stateThere } from '${C}worlds/picture';`,
  `export { crossOf, crossText, targetWorld } from '${C}worlds/outerRefs';`,
  `export { memoryBase } from '${C}memoryBase';`, `export { importProblems, planImport } from '${C}json';`, `export { worldChecks } from '${C}worldChecks';`,
  `export { nextOfBase } from '${C}learnNext/nextOfBase';`, `export { layersOf, storyWaits } from '${C}worldmap/regions/rgLayers';`, `export { prereqOf } from '${C}worldmap/regions/rgEffort';`,
  `export { attackableIn, challengeWorldOf, hasTower, needsWith, storyTalk } from '${C}worldmap/model';`, `export { personNeedsOf } from '${C}worldmap/model/person';`,
  `export { challengeNeed, personBox } from '${C}worldmap/play/challengeBox';`, `export { storyAround, storyRoute } from '${C}storyLock';`, `export { firstStoryGoalStep } from '${C}storyGoal';`,
  `export { backOf } from '${app}ui/stage/stageModel';`, `export { courseSettingsOf } from '${C}json';`,
  `export { t, tFor } from '${app}core/i18n';`, `export { createElement } from 'react';`, `export { renderToStaticMarkup } from 'react-dom/server';`
].filter((x) => !x.includes('courseSettingsOf')).join('\n'));
await build({
  entryPoints: { e: join(workspace, 'entry.tsx') }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')], define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const same = JSON.stringify(got) === JSON.stringify(want);
  if (same) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 1500)}\n  want ${JSON.stringify(want)?.slice(0, 1500)}`); }
};
const ok = (cond, name) => check(name, cond === true, true);

const NOW = Date.UTC(2026, 11, 26, 12);
const [HERE, MATH, HIST, AREA] = [1, 2, 3, 9].map((n) => `7a3e0c1d-2b4f-4c5a-8d6e-0000000000d${n}`);

/* -- The worlds ------------------------------------------------------------------------------------------------------------------ */

const math = madeUpWorld({ seed: 7, name: 'Mathematics', handle: 'math', prefix: 'math', towers: 12, questions: 24, regions: 2, stories: 0, labs: 0 });
math.doc.entities.find((e) => e.ref === '@math/t1').data.name = 'Fractions';
math.doc.entities.find((e) => e.ref === '@math/t5').data.name = 'Equations';
const mathBase = await M.memoryBase(math.doc, { libraryId: MATH, areaId: AREA });
if ('error' in mathBase) throw new Error(mathBase.error);
const mathMap = await M.heightMapOf(mathBase.lib);

const plain = () => madeUpWorld({ seed: 5, name: 'Physics', handle: 'phys', prefix: 'ph', worlds: [{ id: MATH, handle: 'math', name: 'Mathematics' }, { id: HIST, handle: 'hist', name: 'History' }] });
const HAS = '@@math:@math/t1', LACKS = '@@math:@math/t5', SOON = '@@hist:@hist/rome', QUESTION = '@@math:@math/q3';
/** The same file with needs outside: `towers` (name → refs), `story` (refs; the first), `lab` (refs; the first). */
const withNeeds = ({ towers = {}, story = [], lab = [], hint = null, bare = false } = {}) => {
  const { doc, facts } = plain();
  for (const [ref, more] of Object.entries(towers)) { const e = doc.entities.find((x) => x.ref === ref); e.data.needs = [...e.data.needs, ...more]; }
  if (bare) delete doc.episodes[0].needs; else doc.episodes[0].needs = [...doc.episodes[0].needs, ...story];
  doc.worksheets[0].phases[0].tasks[0].towers = [...doc.worksheets[0].phases[0].tasks[0].towers, ...lab];
  if (hint !== null) doc.settings.mapHints = { ...doc.settings.mapHints, ...hint };
  return { doc, facts };
};
/** Twice the same ids: a world with and one without needs outside can be compared to the letter. */
const open = async (doc) => {
  const made = await withSeededIds(11, () => M.memoryBase(doc, { libraryId: HERE, areaId: AREA }));
  if ('error' in made) throw new Error(made.error);
  const cards = (await made.lib.cards('learn')).cards;
  const id = (ref) => made.lib.byImportRef(ref.replace(/^@/, ''), 'entity')?.id ?? made.lib.store.all().find((e) => `@${String(e.data._ref ?? '').replace(/^@/, '')}` === ref)?.id;
  return { ...made, cards, id };
};

/** What the learner has in mathematics: the first five towers, Equations not. */
const picture = (has) => ({ v: 1, at: NOW, map: [mathMap.at, mathMap.count], seen: '', has: has.map((x) => [x, 0]), asked: [], from: [], in: [] });
const five = [...new Set([M.towerIn(mathMap, '@math/t1'), 0, 1, 2, 3, 4, 5, 6])].filter((i) => i !== M.towerIn(mathMap, '@math/t5')).slice(0, 5).map((i) => mathMap.ids[i]);
const nearOf = (libraryId, name, handle, map) => ({ libraryId, areaId: AREA, name, handle, open: true, known: true, worlds: [], groups: [], from: [], movedTo: [], sessions: new Set(), map });
const NEARS = [nearOf(MATH, 'Mathematics', 'math', mathMap), nearOf(HIST, 'History', 'hist', null)];
/** The deciding place as `beside.ts` builds it, from given neighbours and pictures. */
const besideWith = (nears, pictures) => {
  const from = { libraryId: HERE, handle: 'phys', worlds: [{ id: MATH, handle: 'math' }, { id: HIST, handle: 'hist' }] };
  const thereOf = (text) => { const r = M.crossOf(text); const id = r === null ? null : M.targetWorld(from, r.handle); const near = nears.find((n) => n.libraryId === id); return near === undefined ? null : { near, ref: r.ref }; };
  return { thereOf, nearOf: (x) => thereOf(x)?.near ?? null, outer: (text, now) => { const at = thereOf(text); return at === null ? 'away' : M.stateThere(at.near.map, pictures.get(at.near.libraryId), at.ref, now); } };
};
const pictures = new Map([[MATH, picture(five)]]);
const beside = besideWith(NEARS, pictures);
const away = besideWith([], new Map());
const seen = (refs, o = {}) => M.outerSeen(refs, { beside, pictureOf: (id) => pictures.get(id), now: NOW, back: '#/workspace/learn/x/swiat/wieza/t', ...o });

/* -- S1 --------------------------------------------------------------------------------------------------------------------------- */
{
  const s = seen([HAS, LACKS, SOON, `@@math:${M.longId(mathMap.ids[M.towerIn(mathMap, '@math/t5')])}`], { by: 't' });
  check('S1 per world: its name, how many towers one has there, each thing once with its state', s.map((w) => [w.name, w.count, w.things.map((x) => [x.name, x.state])]),
    [['Mathematics', { have: 5, of: 12 }, [['Fractions', 'has'], ['Equations', 'lacks']]], ['History', null, [[null, 'unknown']]]]);
  const href = s[0].things[1].href;
  ok(href.includes(`/${MATH}/swiat/wieza/${M.longId(mathMap.ids[M.towerIn(mathMap, '@math/t5')])}`) && M.backOf(href) === '#/workspace/learn/x/swiat/wieza/t', 'S1 the way there is the tower\'s lasting address, with the way back to this tower');
  ok(/\/swiat\?z=/.test(s[1].things[0].href), 'S1 a thing without a known place: the way leads into that world');
  check('S1 not readable: nothing at all', [seen([HAS, LACKS], { beside: away }), seen([HAS], { beside: null }), seen([])], [[], [], []]);
  check('S1 a question of the other world has no name on its map: a general word, no raw name', seen([QUESTION])[0].things.map((x) => [x.name, x.state]), [[null, 'unknown']]);
  check('S1 no picture yet: no number', seen([HAS], { pictureOf: () => null })[0].count, null);
  check('S1 a tower that has fallen there counts no more', M.haveOf(mathMap, { ...picture([]), has: [[mathMap.ids[0], NOW / 1000 - 5], [mathMap.ids[1], NOW / 1000 + 50], ['gone-from-the-map', 0]] }, NOW), { have: 1, of: 12 });
}

/* -- S2 --------------------------------------------------------------------------------------------------------------------------- */
const T = { a: '@ph/t3', b: '@ph/t6' };
{
  const at = (state) => (ref) => (state[ref] ?? 'away');
  const base = { isTower: (x) => x.startsWith('t'), needs: (x) => ({ t2: ['t1'], t3: ['t2'] })[x] ?? [], conquered: (x) => x === 't1', outerNeeds: (x) => ({ t2: [HAS], t3: [LACKS, SOON] })[x] ?? [] };
  const ep = (more) => ({ id: 'ep', name: 'E', parts: [], checkpoints: [], towers: ['t2', 't3'], ...more });
  const lab = (more) => ({ id: 'lab', name: 'L', towers: ['t3'], review: ['t1'], methods: [], ...more });
  const S = { [HAS]: 'has', [LACKS]: 'lacks', [SOON]: 'unknown' };
  const story = (e, input = {}) => M.layersOf({ ...base, outer: at(S), episodes: [ep(e)], ...input }).stories[0];
  const stated = story({ needs: ['t1'], outer: [HAS, LACKS] });
  check('S2 a story states what it needs outside: named with its state; what is missing there keeps it closed, and counts', [stated.outer, M.storyWaits(stated)], [[{ ref: HAS, state: 'has' }, { ref: LACKS, state: 'lacks' }], { done: 2, total: 3 }]);
  check('S2 stated without anything outside: the needs of its towers do not count', [story({ needs: ['t1'] }).outer, M.storyWaits(story({ needs: ['t1'] }))], [undefined, null]);
  check('S2 not stated: derived from its towers, like the towers here', story({}).outer, [{ ref: HAS, state: 'has' }, { ref: LACKS, state: 'lacks' }, { ref: SOON, state: 'unknown' }]);
  const hinted = { regions: [], short: new Map(), at: new Map(), stories: new Map([['ep', { of: 'ep', required: ['t1', HAS], refreshed: [], taught: [], story: [] }]]), labs: new Map([['lab', { of: 'lab', needs: ['t1', LACKS], open: 'any' }]]) };
  check('S2 by the hint of the map', story({}, { hints: hinted }).outer, [{ ref: HAS, state: 'has' }]);
  check('S2 not looked at yet, or had: open', [M.storyWaits(story({ needs: ['t1'], outer: [HAS, SOON] })), M.countsOf(story({ needs: [], outer: [HAS, SOON, LACKS] }).outer)], [null, { has: 1, lacks: 1 }]);
  check('S2 begun or finished: never closed again', M.storyWaits({ ...stated, progress: { partsDone: 0, partsTotal: 0, done: true } }), null);
  const labOf = (l, input = {}) => { const x = M.layersOf({ ...base, outer: at(S), labs: [lab(l)], ...input }).labs[0]; return [x.open, x.missing, x.missingTowers, x.outer]; };
  check('S2 a laboratory: what is missing outside closes it like a tower here', [labOf({ outer: [LACKS] }), labOf({ outer: [HAS, SOON] })], [[false, 1, [], [{ ref: LACKS, state: 'lacks' }]], [true, 0, [], [{ ref: HAS, state: 'has' }, { ref: SOON, state: 'unknown' }]]]);
  check('S2 a laboratory\'s own rule ("any" of them) counts them together', labOf({}, { hints: hinted }), [true, 0, [], [{ ref: LACKS, state: 'lacks' }]]);
  const none = (o) => JSON.stringify(M.layersOf({ ...base, episodes: [ep(o ? { needs: ['t1'], outer: [LACKS] } : { needs: ['t1'] }), ep(o ? { id: 'e2' } : { id: 'e2' })], labs: [lab(o ? { outer: [LACKS] } : {})], outer: () => 'away', ...(o ? {} : { outerNeeds: () => [] }) }));
  check('S2 not readable: the layers are those of a world that needs nothing outside', none(true), none(false));
}

/* -- S3, S4 ------------------------------------------------------------------------------------------------------------------------ */
{
  const learnerOf = (cards, n, more) => ({ holder: { kind: 'local' }, progress: { answers: new Map(madeUpAnswers(cards, { learner: n, seed: 3, now: NOW }).map((a) => [a.id, a])), values: {}, suspended: new Set(), runs: new Map(), positions: new Map() }, ...more });
  const needs = { towers: { [T.a]: [HAS, LACKS], [T.b]: [HAS, SOON] }, story: [LACKS], lab: [LACKS] };
  const far = await open(withNeeds(needs).doc), near = await open(plain().doc);
  const run = (b, n, look) => M.nextOfBase(b.lib, b.cards, learnerOf(b.cards, n, look === null ? {} : { beside: { outer: look.outer } }), { now: NOW });
  const facts = (x) => JSON.stringify([x.step, x.layers, [...x.chapters.entries()], [...x.state.towers.entries()].map(([id, s]) => [id, s.conquered])]);
  for (const n of [0, 2, 4]) check(`S3 learner ${n}, not readable: the same step, layers and chapters as in a world without needs outside`, facts(run(far, n, away)), facts(run(near, n, null)));
  check('S3 no neighbours known at all: the same', facts(run(far, 2, null)), facts(run(near, 2, null)));

  const all = run(far, 4, beside);
  const story = all.layers.stories.find((s) => s.id === far.lib.docs('episode').find((d) => d.data._ref === 'ph/ep0' || d.data._ref === '@ph/ep0')?.id) ?? all.layers.stories[0];
  check('S3 everything here is known: only what lacks over there closes the story and the laboratory', [M.storyWaits(story) !== null, story.missing, all.layers.labs[0].open, all.layers.labs[0].missingTowers], [true, [], false, []]);
  const won = run(far, 4, besideWith(NEARS, new Map([[MATH, picture(mathMap.ids)]])));
  check('S3 … and won over there both are open at once', [M.storyWaits(won.layers.stories.find((s) => s.id === story.id)), won.layers.labs[0].open], [null, true]);
  /* A tower whose needs here are all won: open to the next step only when mathematics is there, too. */
  const id = far.id(T.a), state = { ...all.state, towers: new Map([...all.state.towers].map(([k, s]) => [k, { ...s, conquered: k !== id }])) };
  const region = all.model.towers.get(id).path[0];
  const has = { ...state, options: won.state.options };
  check('S3 a tower waits for its tower over there, then not', [M.attackableIn(all.model, state, region).includes(id), M.attackableIn(all.model, has, region).includes(id)], [false, true]);
  const inner = all.model.towers.get(id).needs.length;
  const bar = (st, x) => M.prereqOf(M.neededIn(all.model, st, x), M.hasNeeded(st, x));
  check('S3 the bar of a tower counts what is sure (had 1, missing 1), not what is still looked up', [bar(state, id), bar(state, far.id(T.b)).total - all.model.towers.get(far.id(T.b)).needs.length], [{ done: inner + 1, total: inner + 2 }, 1]);

  /* S4 */
  const ep = far.lib.docs('episode').find((d) => d.id === story.id);
  const ins = all.still.data.episodeIns.get(ep.id);
  ok(ins.needRefs.includes(LACKS) && ins.outer.length === 1, 'S4 the story\'s own needs keep "@@…" as they are written');
  const cw = M.challengeWorldOf(all.model);
  const begin = run(far, 0, beside);
  const isTower = (x) => all.model.towers.has(x);
  const pn = M.personNeedsOf(ins.needRefs, story.required, isTower, []);
  const early = M.storyTalk(M.challengeWorldOf(begin.model), begin.state, pn), late = M.storyTalk(cw, all.state, pn), done = M.storyTalk(cw, won.state, pn);
  check('S4 a person asks only questions of this world and names the rest', [early.talk, early.asks.some((x) => String(x).includes('@@')), early.outer, late.talk, late.asks, late.outer, done.talk], ['lock', false, [LACKS], 'lock', [], [LACKS], 'bubble']);
  check('S4 not stated by the story: what the map derives is named, too', M.personNeedsOf(undefined, [], isTower, [LACKS]), { towers: [], questions: [], outer: [LACKS] });
  const says = (asks, elsewhere) => { const b = M.personBox(M.t, { name: 'Mia', before: 'Show me.', welcome: 'Come in.', asks, elsewhere }); return [b.talk, b.line, b.buttons.map((x) => x.key)]; };
  check('S4 nothing left to ask, something missing elsewhere: a lock without a question and without "Listen"', [says([], true), says([], false), says(['g'], true)],
    [['lock', M.t('cogitaWorlds.needs.person'), []], ['bubble', 'Come in.', ['listen']], ['lock', 'Show me.', ['answer', 'getToKnow']]]);
  const need = M.challengeNeed(M.challengeWorldOf(begin.model), begin.state, { kind: 'withFoundation', tower: id });
  ok(need.towers.length > 0 && need.towers.every(isTower), 'S4 the arena with the whole foundation brings only guardians of this world');
}

/* -- S5 --------------------------------------------------------------------------------------------------------------------------- */
{
  const doc = {
    format: 'recreatio.cogita.course', version: 1, name: 'Facts', settings: { handle: 'phys', worlds: [{ id: MATH, handle: 'math', name: 'Mathematics' }] },
    kinds: [{ ref: '@f/topic', name: 'Topic', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'needs', label: 'Needs', type: 'ref', multi: true, prerequisite: 'up' }] }],
    entities: [
      { ref: '@f/plain', kinds: ['@f/topic'], data: { name: 'No questions of its own', needs: [LACKS] } },
      ...['one', 'two', 'three'].flatMap((n, i) => [
        { ref: `@f/${n}`, kinds: ['@f/topic'], data: { name: n, needs: i === 0 ? [] : i === 1 ? ['@f/one', HAS] : ['@f/one', '@f/plain'] } },
        { ref: `@f/q-${n}`, kinds: ['question'], data: { form: 'one', prompt: `${n}?`, about: [`@f/${n}`], options: ['a', 'b'], correct: [0] } }
      ])
    ], flows: [], views: []
  };
  const b = await open(doc);
  const learner = (look) => ({ progress: { answers: new Map(), values: {}, suspended: new Set(), runs: new Map(), positions: new Map(), readings: new Map() }, marks: () => [], spacing: undefined, beside: look === null ? null : { outer: look.outer } });
  const locks = (look) => M.storyRoute(b.lib, b.cards, learner(look), b.id('@f/three')).map((s) => [b.lib.entry(s.id).data.name, s.lock.missing.length, s.lock.outer ?? []]);
  const three = locks(beside).at(-1);
  check('S5 the lock names what lacks over there, also through an entry without questions; what one has does not lock', [three[2], M.storyRoute(b.lib, b.cards, learner(beside), b.id('@f/two')).at(-1).lock.outer], [[LACKS], undefined]);
  check('S5 not readable: the same lock as before', JSON.stringify(locks(away)), JSON.stringify(locks(null)));
  const step = (id, outer) => ({ id, learned: false, lock: { missing: [], weak: [], ...(outer === undefined ? {} : { outer }) } });
  const cards = b.cards.filter((c) => c.key.length > 0);
  check('S5 "Set as goal" starts at nothing that is still closed over there', [M.firstStoryGoalStep([step(b.id('@f/three'), [LACKS])], cards, new Set()), M.firstStoryGoalStep([step(b.id('@f/three'))], cards, new Set())?.kind], [null, 'topic']);
}

/* -- S6 --------------------------------------------------------------------------------------------------------------------------- */
{
  const bad = plain().doc;
  bad.kinds[0].fields.push({ key: 'opens', label: 'Opens', type: 'ref', multi: true, prerequisite: 'down' });
  bad.entities.find((e) => e.ref === '@ph/t2').data.opens = [LACKS];
  const into = await open(plain().doc);
  const blocked = (doc) => M.importProblems(into.lib, M.planImport(into.lib, doc)).blocked;
  const [no, yes] = [blocked(bad), blocked(withNeeds({ towers: { [T.a]: [LACKS] } }).doc)];
  ok(no.length === 1 && no[0].includes('"down"') && no[0].includes('@math/t5'), `S6 "prerequisite": "down" into another world stops the import, with the way out (${no.length})`);
  check('S6 "prerequisite": "up" into another world does not', yes, []);

  const far = await open(withNeeds({ towers: { [T.a]: [HAS, '@@math:@math/nowhere'] } }).doc);
  const report = M.worldChecks(far.lib, { cards: far.cards });
  const asked = [];
  const found = await M.outerFound(far.lib, far.cards, null, { ask: async (id) => { asked.push(id); return id === MATH ? NEARS[0] : null; } });
  const codes = (list) => [...new Set(list.map((f) => f.code))].filter((c) => c.startsWith('outer')).sort();
  check('S6 the app names what is wrong across worlds; the report the AI reads says nothing of it', [codes(found), codes(report.findings), codes(M.withOuter(report, found).findings)], [['outerMissing', 'outerNeed'], [], ['outerMissing', 'outerNeed']]);
  const none = [];
  check('S6 a world without needs outside asks nobody', [await M.outerFound(into.lib, into.cards, null, { ask: async (id) => { none.push(id); return null; } }), none], [[], []]);
}

/* -- S7 --------------------------------------------------------------------------------------------------------------------------- */
{
  const draw = (lang, list) => M.renderToStaticMarkup(M.createElement(M.OuterWorlds, { worlds: list, t: M.tFor(lang) }));
  const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([.:,;])/g, '$1').trim();
  const says = { en: ['you have 5 of the 12 towers there', 'you have it', 'go there and win it', 'still being looked up'], de: ['Du hast dort 5 von 12 Türmen', 'du hast ihn', 'Geh hin und gewinne ihn', 'noch nachgesehen'], pl: ['masz tam 5 z 12 wież', 'już ją masz', 'przejdź tam i zdobądź ją', 'jeszcze sprawdzamy'] };
  for (const lang of ['en', 'de', 'pl']) {
    const line = text(draw(lang, seen([HAS, LACKS, SOON])));
    ok(says[lang].every((x) => line.includes(x)) && !line.includes('@') && !line.includes('{') && !line.includes('<b>'), `S7 ${lang}: ${line}`);
  }
  check('S7 not readable: not a single element', draw('en', seen([HAS, LACKS], { beside: away })), '');
  check('S7 one line where only the reason stands', M.outerWhy(M.t, seen([HAS, LACKS, SOON])), ['First, in the world “Mathematics”: Equations']);
}

const drawn = process.argv.find((a) => a === '--pictures' || a === '--pictures=away');
if (drawn !== undefined) {
  const { pictures: draw } = await import('./harness/worldsNeeds.mjs');
  await mkdir(join(process.cwd(), '..', 'night'), { recursive: true });
  await draw({ ok, out: join(process.cwd(), '..', 'night'), only: drawn === '--pictures' ? null : 'away' });
}

console.log(failed === 0 ? `worlds, what one sees: ${passed} checks passed` : `${failed} of ${failed + passed} checks FAILED`);
process.exit(failed === 0 ? 0 : 1);
