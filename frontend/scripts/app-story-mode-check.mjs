/**
 * 2026-12-26 (documentation/COGITA-ORDER.md D6/D7) — WHICH STORY IS FOR WHOM: the four kinds of story (guide 1.7: alone only, with a
 * teacher only, two versions, one for both) × teacher mode on/off × every place that lists stories:
 *   1. `storyUse` / `storyFits` / `needsTeacher` (also: "episode", no flow, a flow from a template);
 *   2. `storiesFor`;
 *   3. the map's layers (`layerDataOf`: people, house box, next step) — no lesson-only story in the learner's layers, the sign in teacher mode;
 *   4. the page module "Wybór nauki" (`catalogOf` + `resolveWays`);
 *   5. the Stories page (`EpisodeTab`, learner and author, and the address to a lesson-only story) and a tower's box (`TowerLayers`).
 *
 *   node scripts/app-story-mode-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-story-mode-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const C = `${app}cogita/`;
await writeFile(entry, [
  `export { memoryBase } from '${C}memoryBase';`, `export { worldInputOf } from '${C}worldmap/wmInput';`, `export { readWorld } from '${C}worldmap/wmGraph';`,
  `export { linesOf } from '${C}worldmap/wmLines';`, `export { mapDataOf } from '${C}worldmap/regions/useMapData';`,
  `export { storiesFor, storyUse, storyFits, needsTeacher } from '${C}story/storyMode';`,
  `export { catalogOf, resolveWays, readWays } from '${C}choose/chooseModel';`, `export { wayLabel } from '${C}choose/WayBits';`,
  `export { setTeachChoice } from '${C}lesson/teachChoice';`, `export { CogitaContext } from '${C}ui';`,
  `export { EpisodeTab } from '${C}episode/EpisodeTab';`, `export { TowerLayers } from '${C}worksheet/LayerLinks';`,
  `export { t } from '${app}core/i18n';`, `export { createElement } from 'react';`, `export { renderToStaticMarkup } from 'react-dom/server';`
].join('\n'));
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')], banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

/* The server render says for every frame that it has no layout effects: noise here. */
const say = console.error;
console.error = (m, ...rest) => { if (!String(m).startsWith('Warning: useLayoutEffect')) say(m, ...rest); };
let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* == One tower, and a story of every kind ============================================================================================= */
const node = (id, type, config = {}) => ({ id, type, x: 0, y: 0, config });
const flow = (ref, use, more = {}) => ({ ref, name: ref, ...(use === undefined ? {} : { use }), look: 'reading', start: 'a', graph: { nodes: [node('a', 'show', { of: '@w/s1' }), node('z', 'end')], edges: [{ id: 'e', from: 'a', out: 'next', to: 'z', in: 'in' }] }, ...more });
const episode = (ref, name, f) => ({ ref, name, kind: 'story', ...(f === undefined ? {} : { flow: f }), towers: ['@w/t1'], segments: f === undefined ? [{ id: 's1', name: 'One', slides: ['@w/s1'] }] : [], markers: [], checkpoints: [], questions: [] });
const world = {
  format: 'recreatio.cogita.course',
  kinds: [
    { ref: '@w/k/temat', name: 'Topic', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Name', type: 'line' }] },
    { ref: '@w/k/slajd', name: 'Slide', label: '{tytul}', fields: [{ key: 'tytul', label: 'Title', type: 'line' }, { key: 'o', label: 'About', type: 'ref', to: ['@w/k/temat'] }] }
  ],
  entities: [
    { ref: '@w/t1', kinds: ['@w/k/temat'], data: { nazwa: 'Limestone' } },
    { ref: '@w/s1', kinds: ['@w/k/slajd'], data: { tytul: 'Limestone', o: '@w/t1' } },
    { ref: '@w/q1', kind: 'question', data: { form: 'one', prompt: 'What is limestone?', options: ['a rock', 'a tree'], correct: [0], explanation: 'A rock.', about: ['@w/t1'] } }
  ],
  flows: [
    flow('@w/f/alone', 'self'), flow('@w/f/teacher', 'lesson'), flow('@w/f/two-self', 'self'), flow('@w/f/two-lesson', 'lekcja'),
    flow('@w/f/marked', 'episode')
  ],
  views: [{ ref: '@w/v', name: 'World', mode: 'landscape', landscape: { style: 'world' } }],
  episodes: [
    episode('@w/ep/alone', 'Alone', '@w/f/alone'),
    episode('@w/ep/teacher', 'Teacher', '@w/f/teacher'),
    episode('@w/ep/two-self', 'Two, alone', '@w/f/two-self'),
    episode('@w/ep/two-lesson', 'Two, class', '@w/f/two-lesson'),
    episode('@w/ep/marked', 'Both', '@w/f/marked'),
    episode('@w/ep/segments', 'Segments', undefined)
  ]
};
const made = await M.memoryBase(world);
if ('error' in made) throw new Error(made.error);
const lib = made.lib;
const cards = (await lib.cards()).cards;
const idOf = (ref) => lib.byImportRef(ref, 'episode')?.id ?? lib.docs('episode').find((d) => d.data._ref === `@${ref}` || d.data._ref === ref).id;
const nameOfId = new Map(lib.docs('episode').map((d) => [d.id, d.data.name]));
const names = (ids) => ids.map((id) => nameOfId.get(id)).sort();

const uses = Object.fromEntries(lib.docs('episode').map((d) => [d.data.name, M.storyUse(lib, { id: d.id, flow: d.data.flow })]));
check('storyUse: the four kinds, "episode" and no flow', uses, { Alone: 'self', Teacher: 'lesson', 'Two, alone': 'self', 'Two, class': 'lesson', Both: 'both', Segments: 'both' });
check('storyUse: a flow from a template takes its word; a flow that is gone is for both', [
  M.storyUse({ docs: () => [{ id: 'f', data: { template: 'tpl' } }, { id: 'tpl', data: { use: 'lesson' } }] }, { id: 'e', flow: 'f' }),
  M.storyUse({ docs: () => [] }, { id: 'e', flow: 'nowhere' })
], ['lesson', 'both']);
check('storyFits: use × teaching', ['self', 'lesson', 'both'].map((u) => [M.storyFits(u, false), M.storyFits(u, true)]), [[true, false], [false, true], [true, true]]);
check('needsTeacher: only a lesson-only story, only without teacher mode', ['self', 'lesson', 'both'].map((u) => [M.needsTeacher(u, false), M.needsTeacher(u, true)]), [[false, false], [true, false], [false, false]]);

const ALONE = ['Alone', 'Both', 'Segments', 'Two, alone'];
const TEACH = ['Both', 'Segments', 'Teacher', 'Two, class'];
const ALL = ['Alone', 'Both', 'Segments', 'Teacher', 'Two, alone', 'Two, class'];

check('storiesFor: learner', names(M.storiesFor(lib, false).map((e) => e.id)), ALONE);
check('storiesFor: teacher mode', names(M.storiesFor(lib, true).map((e) => e.id)), TEACH);

/* == The map's layers ================================================================================================================ */
const input = M.worldInputOf(lib, cards);
const w = M.readWorld(input);
const lines = M.linesOf(w, input.flows);
const map = (teaching) => M.mapDataOf(lib, w, lines, cards, teaching);
const onMap = (d) => names(d.layers.stories.map((s) => s.id));
check('map: a learner has no lesson-only story', onMap(map(false)), ALONE);
check('map: teacher mode', onMap(map(true)), TEACH);
check('map: left open (export) — every story, names untouched', [onMap(map()), map().layers.stories.every((s) => !s.name.includes('teacher'))], [ALL, true]);
const learner = map(false);
const lesson = [idOf('w/ep/teacher'), idOf('w/ep/two-lesson')];
check('map: no lesson-only story in the learner\'s layers, names, positions or anchors', [
  lesson.some((id) => learner.layers.stories.some((s) => s.id === id)), lesson.some((id) => learner.names.has(id)), lesson.some((id) => learner.episodeIns.has(id)), lesson.some((id) => learner.layers.anchors.some((a) => a.id === id))
], [false, false, false, false]);
check('map: the author\'s check still sees every story', names(learner.sourceInput.episodes.map((e) => e.id)), ALL);
check('map: in teacher mode the lesson-only stories are signed, the others not', map(true).layers.stories.map((s) => s.name).sort(), ['Both', 'Segments', 'Teacher · with a teacher', 'Two, class · with a teacher']);

/* == "Wybór nauki" (the page module) ================================================================================================= */
const ways = (teaching) => M.resolveWays(M.readWays('["episode:*"]'), M.catalogOf(lib), teaching);
check('ways: learner', [names(ways(false).ways.map((x) => x.id)), ways(false).missing], [ALONE, []]);
check('ways: teacher mode, with the sign', [names(ways(true).ways.map((x) => x.id)), names(ways(true).ways.filter((x) => x.withTeacher).map((x) => x.id))], [TEACH, ['Teacher', 'Two, class']]);
check('ways: one lesson-only story named for a learner is simply not there', (() => { const r = M.resolveWays(M.readWays('["episode:@w/ep/teacher"]'), M.catalogOf(lib), false); return [r.ways.length, r.missing.length]; })(), [0, 0]);
check('ways: the editor (mode left open) offers all', names(ways(undefined).ways.map((x) => x.id)), ALL);
check('ways: the sign stands in the way\'s label', M.wayLabel(M.t, ways(true).ways.find((x) => x.withTeacher), 0).endsWith('with a teacher'), true);

/* == The Stories page and a tower's box =============================================================================================== */
const render = (writes, el) => M.renderToStaticMarkup(M.createElement(M.CogitaContext.Provider, { value: { lib, me: null, writes, href: (...x) => `#/${x.join('/')}` } }, el));
const tab = (writes, trail = []) => render(writes, M.createElement(M.EpisodeTab, { trail, learner: null, go: () => undefined }));
const listed = (html) => names([...nameOfId.keys()].filter((id) => html.includes(`<strong>${nameOfId.get(id)}</strong>`)));
const signs = (html) => (html.match(/data-story-teacher/g) ?? []).length;
const tower = w.places.keys().next().value;
const box = () => render(false, M.createElement(M.TowerLayers, { place: tower }));
const boxed = (html) => names([...html.matchAll(/data-world-layer-episode="([^"]+)"/g)].map((m) => m[1]));
for (const teaching of [false, true]) {
  M.setTeachChoice(lib.libraryId, teaching ? 'lead' : 'learn');
  const mode = teaching ? 'teacher mode' : 'learner';
  check(`Stories page, ${mode}`, [listed(tab(false)), signs(tab(false))], [teaching ? TEACH : ALONE, teaching ? 2 : 0]);
  check(`Stories page, author (${mode}): every story, the sign on the lesson-only ones`, [listed(tab(true)), signs(tab(true))], [ALL, 2]);
  check(`tower box, ${mode}`, [boxed(box()), signs(box())], [teaching ? TEACH : ALONE, teaching ? 2 : 0]);
}
M.setTeachChoice(lib.libraryId, 'learn');
const closed = tab(false, [idOf('w/ep/teacher')]);
check('address to a lesson-only story, learner: one sentence and a way back, no error', [closed.includes('data-story-lesson-only'), closed.includes('This story is told together with a teacher.'), closed.includes('<button'), closed.includes('wk-error')], [true, true, true, false]);
check('address to a story for both plays without asking', tab(false, [idOf('w/ep/segments')]).includes('data-story-lesson-only'), false);

console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
