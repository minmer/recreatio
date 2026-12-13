/**
 * 2026-12-13 — „WYBÓR NAUKI" (Seitenbaustein `cogita-choose`, `pages/parts/choose.tsx`, `chooseViews.tsx`, `cogita/choose/`) und das
 * ganze Fenster für Odcinki und Arkusze (`ui/FullFrame.tsx`) — ohne Browser:
 *   1. die Einstellungen: im Verzeichnis, JSON hin und zurück (Export → Import → dieselbe Tafel), das Beispiel beschrieben;
 *   2. Kacheln: Reihenfolge und Wahl des Besitzers (`tiles`), leere Arten fehlen für Leser, eigene Titel;
 *   3. die Wege: Kachel → Liste (ein einziger Eintrag: gleich er), Eintrag aus der Liste → „‹" zur Liste, aus der Kachel → zur Seite;
 *   4. was eine Baza für die Kacheln hat (`contentOf`): die Weltkarte (keine Teilwelt einer Klasse), Odcinki und Arkusze mit Stand;
 *   5. gezeichnet (Server) in jeder Grösse: Streifen, Block, hoch, schmal — mit und ohne Inhalt, ohne Zugang;
 *   6. im ganzen Fenster: die Liste und der gewählte Eintrag (`ChooseFull`), die Welt als Spiel; Spieler und Arkusz tragen ihren
 *      Knopf „Pełny ekran" — nicht aber im Fenster des Bausteins und nicht auf der Leinwand der Zajęcia (`InFullFrame`).
 *
 *   node scripts/app-learn-choice-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-learn-choice-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/choose/chooseModel';
export { cogitaChoosePart, chooseRead } from '${app}pages/parts/choose';
export { ChooseBody, contentOf } from '${app}pages/parts/chooseViews';
export { ChooseFull } from '${app}cogita/choose/ChooseFull';
export { EpisodePlayer } from '${app}cogita/episode/EpisodePlayer';
export { WorksheetRun } from '${app}cogita/worksheet/WorksheetRun';
export { readWorksheet } from '${app}cogita/layers/layers';
export { episodesOf } from '${app}cogita/episode/episodeLib';
export { InFullFrame } from '${app}ui/FullFrame';
export { partOf, palette } from '${app}pages/parts/registry';
export { partSize } from '${app}pages/part';
export { memoryBase } from '${app}cogita/memoryBase';
export { CogitaContext } from '${app}cogita/ui';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({
  entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  loader: { '.css': 'empty', '.worker.ts': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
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
const count = (html, needle) => html.split(needle).length - 1;
const h = M.createElement;
const draw = (node) => {
  const was = console.error;
  console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect')) was(...a); };
  try { return M.renderToStaticMarkup(node); }
  catch (e) { return `RENDER ERROR ${e instanceof Error ? e.stack : String(e)}`; }
  finally { console.error = was; }
};

/* == 1. Die Einstellungen ============================================================================================================== */
const part = M.partOf('cogita-choose');
check('the kind is registered and can be added', [part?.kind, M.palette().some((p) => p.kind === 'cogita-choose')], ['cogita-choose', true]);
const RAW = {
  title: 'Jak chcesz się dziś uczyć?', library: 'lib-1', tiles: 'stories, world', view: 'view-1',
  worldTitle: 'Mapa przygód', worldText: 'Idź dalej.', storiesTitle: 'Przygody', storiesText: 'Słuchaj.', worksheetsTitle: 'Ćwiczenia', worksheetsText: 'Krok po kroku.', answers: 'area-1'
};
{
  const json = part.json.toJson(RAW);
  check('export: every set key, as a string', json, RAW);
  check('import ← export: the same table', part.json.fromJson(json), RAW);
  check('import: unknown values are kept as strings, empty ones dropped', part.json.fromJson({ title: '', tiles: ['worksheets', 'world'], extra: 3 }), { tiles: 'worksheets\nworld', extra: '3' });
  const described = Object.keys(part.json.keys);
  check('every key of the example is described (and the fields are)', [Object.keys(part.json.example).every((k) => described.includes(k)), ['tiles', 'view', 'worldTitle', 'storiesText', 'answers'].every((k) => described.includes(k))], [true, true]);
  check('missing: without a base it says so; with one nothing', [typeof part.missing({}) === 'string', part.missing({ library: 'x' })], [true, null]);
  check('hasContent: only with a base', [part.hasContent({}), part.hasContent({ library: 'x' })], [false, true]);
  check('sizes: each says what it shows (strip ≠ block ≠ tall)', new Set(['strip', 'block', 'tall'].map((hh) => part.shows(RAW, M.partSize({ colSpan: 6, rowSpan: hh === 'strip' ? 1 : hh === 'block' ? 3 : 5 })))).size, 3);
  const c = M.chooseRead(RAW);
  check('read: order of the owner, own titles', [c.tiles, c.own.stories.title, c.own.world.text, c.view], [['stories', 'world'], 'Przygody', 'Idź dalej.', 'view-1']);
}

/* == 2. Kacheln ======================================================================================================================== */
check('readTiles: empty → all three in the default order', M.readTiles(''), ['world', 'stories', 'worksheets']);
check('readTiles: the owner’s order, separators , ; space and newline, case, duplicates, unknown words', M.readTiles('Worksheets;world\nWORLD foo, stories'), ['worksheets', 'world', 'stories']);
check('readTiles: nothing usable → all three', M.readTiles('maps, cards'), ['world', 'stories', 'worksheets']);
check('readTiles: one tile only', M.readTiles('stories'), ['stories']);
{
  const full = { world: 'v', stories: 2, worksheets: 1 };
  const order = M.readTiles('worksheets, stories, world');
  check('visibleTiles: all with content, in the owner’s order', M.visibleTiles(order, full).map((x) => x.tile), ['worksheets', 'stories', 'world']);
  check('visibleTiles: an empty kind is hidden for readers (no world map, no worksheets)', M.visibleTiles(order, { world: null, stories: 2, worksheets: 0 }).map((x) => x.tile), ['stories']);
  check('visibleTiles: writers see empty ones, marked', M.visibleTiles(order, { world: null, stories: 2, worksheets: 0 }, true).map((x) => `${x.tile}:${x.empty}`), ['worksheets:true', 'stories:false', 'world:true']);
  check('visibleTiles: a tile the owner left out stays out even with content', M.visibleTiles(M.readTiles('world'), full).map((x) => x.tile), ['world']);
  check('visibleTiles: nothing in the base → nothing', M.visibleTiles(order, { world: null, stories: 0, worksheets: 0 }), []);
}

/* == 3. Die Wege ======================================================================================================================= */
check('openTile: world opens the map (no list)', M.openTile('world', []), { tile: 'world', item: null, direct: false });
check('openTile: several stories → the list', M.openTile('stories', ['a', 'b']), { tile: 'stories', item: null, direct: false });
check('openTile: exactly one worksheet → that worksheet, directly', M.openTile('worksheets', ['w1']), { tile: 'worksheets', item: 'w1', direct: true });
check('openItem: from the list / from the tile on the page', [M.openItem('stories', 'e1', true), M.openItem('stories', 'e1', false)],
  [{ tile: 'stories', item: 'e1', direct: false }, { tile: 'stories', item: 'e1', direct: true }]);
check('closeItem: an item from the list goes back to the list (revision flag dropped)', M.closeItem({ tile: 'stories', item: 'e1', direct: false, revision: true }), { tile: 'stories', item: null, direct: false });
check('closeItem: an item opened directly goes back to the page; so does the world', [M.closeItem({ tile: 'worksheets', item: 'w1', direct: true }), M.closeItem({ tile: 'world', item: null, direct: false })], [null, null]);
check('markOf: new / started / done', [M.markOf(undefined), M.markOf({ step: 'x' }), M.markOf({ done: true })], ['new', 'started', 'done']);
check('isWorldData: a world view yes; a landscape, a class sub-world, garbage no',
  [M.isWorldData({ landscape: { style: 'world' } }), M.isWorldData({ landscape: {} }), M.isWorldData({ landscape: { style: 'world' }, forClass: 'area-x' }), M.isWorldData(null)], [true, false, false, false]);

/* == 4. Eine Baza mit allem ============================================================================================================ */
const question = (ref, prompt, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt, options: ['a', 'b'], correct: [0], about: ['@c/t1'], ...more } });
const base = {
  format: 'recreatio.cogita.course',
  kinds: [{ ref: '@c/k/temat', name: 'Temat', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] }],
  entities: [
    { ref: '@c/t1', kinds: ['@c/k/temat'], data: { nazwa: 'Wapień' } },
    { ref: '@c/t2', kinds: ['@c/k/temat'], data: { nazwa: 'Jaskinia' } },
    question('@c/q1', 'Z czego jest wapień?', { group: 'wapien' }),
    question('@c/q2', 'Gdzie są nacieki?', { group: 'nacieki', about: ['@c/t2'] })
  ],
  views: [
    { ref: '@c/klasa', name: 'Klasa 2b', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@c/k/temat' } }], landscape: { style: 'world' }, forClass: 'area-2b' },
    { ref: '@c/mapa', name: 'Mapa', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@c/k/temat' } }], landscape: { style: 'world' } }
  ],
  episodes: [
    { ref: '@c/ep/a', name: 'Wyprawa do jaskini', kind: 'story', segments: [{ id: 'a', name: 'Wejście', links: { groups: ['wapien'] } }, { id: 'b', name: 'Komora' }] },
    { ref: '@c/ep/b', name: 'Powrót', kind: 'story', segments: [{ id: 'a', name: 'Droga' }] }
  ],
  worksheets: [{ ref: '@c/ws', name: 'Skały wokół nas', subject: 'geografia', phases: [{ id: 'p1', name: 'Rozgrzewka', purpose: 'review', tasks: [{ id: 't1', title: 'Wapień', final: '@c/q1' }] }] }]
};
const made = await M.memoryBase(base);
if ('error' in made) throw new Error(made.error);
const lib = made.lib;
const empty = await M.memoryBase({ format: 'recreatio.cogita.course', kinds: base.kinds, entities: base.entities.slice(0, 2) });
if ('error' in empty) throw new Error(empty.error);
const idOf = (ref) => lib.byImportRef(ref.slice(1))?.id;
const EP_A = lib.docs('episode').find((d) => d.data.name === 'Wyprawa do jaskini')?.id;
const EP_B = lib.docs('episode').find((d) => d.data.name === 'Powrót')?.id;
const WS = lib.docs('worksheet')[0]?.id;
const MAP = lib.docs('view').find((d) => d.data.name === 'Mapa')?.id;
const KLASA = lib.docs('view').find((d) => d.data.name === 'Klasa 2b')?.id;
check('fixture: two episodes, one worksheet, two views', [typeof EP_A, typeof EP_B, typeof WS, typeof MAP, typeof KLASA], ['string', 'string', 'string', 'string', 'string']);
const fakeLearner = (positions) => ({ progress: { positions: new Map(Object.entries(positions)) }, subscribe: () => () => undefined });
{
  const c = M.contentOf(lib, '', null);
  check('contentOf: the world map of the base (not the class sub-world), counts', [c.world, c.stories, c.worksheets], [MAP, 2, 1]);
  check('contentOf: items with names, all new without a learner', [c.items.stories.map((x) => x.name).sort(), c.items.worksheets.map((x) => `${x.name}:${x.mark}`)], [['Powrót', 'Wyprawa do jaskini'], ['Skały wokół nas:new']]);
  check('contentOf: the owner’s view wins (even a class view); an unknown one falls back to the base’s world', [M.contentOf(lib, KLASA, null).world, M.contentOf(lib, 'nope', null).world], [KLASA, MAP]);
  const learner = fakeLearner({ [`episode:${EP_A}`]: { flow: `episode:${EP_A}`, step: 'b', visited: ['a'], at: 1, done: true }, [`worksheet:${WS}`]: { flow: `worksheet:${WS}`, step: 't1', visited: [], at: 1 } });
  const marks = M.contentOf(lib, '', learner);
  check('contentOf: the learner’s marks (episode done, worksheet started, other new)',
    [marks.items.stories.find((x) => x.id === EP_A)?.mark, marks.items.stories.find((x) => x.id === EP_B)?.mark, marks.items.worksheets[0].mark], ['done', 'new', 'started']);
  const nothing = M.contentOf(empty.lib, '', null);
  check('contentOf: a base without world, episodes, worksheets', [nothing.world, nothing.stories, nothing.worksheets], [null, 0, 0]);
}

/* == 5. Gezeichnet ===================================================================================================================== */
const ctxValue = (l) => ({ lib: l, name: 'Podgląd', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' });
const size = (colSpan, rowSpan) => M.partSize({ colSpan, rowSpan });
const body = (l, config, s, more = {}) => draw(h(M.ChooseBody, { config: M.chooseRead({ library: 'lib-1', ...config }), ctx: { moduleId: 'mod-123456', size: s, ...(more.whole ? { whole: true } : {}) }, lib: l, cg: l == null ? null : ctxValue(l), learner: more.learner ?? null, line: more.line ?? null, initial: more.initial ?? null }));
{
  const block = body(lib, {}, size(6, 3));
  check('block: no render error', block.startsWith('RENDER ERROR') ? block.slice(0, 300) : 'ok', 'ok');
  check('block: three tiles in the default order, each a button that opens', [/data-choose="world,stories,worksheets"/.test(block), count(block, 'data-choose-open='), /data-choose-size="block"/.test(block)], [true, 3, true]);
  check('block (wide): the first items as quick picks (2 stories, 1 worksheet), no "all" link', [count(block, 'data-choose-item='), count(block, 'data-choose-all=')], [3, 0]);
  check('block: app titles and counts (Polish plurals)', [block.includes('Odkrywaj świat'), block.includes('2 opowieści'), block.includes('1 karta pracy')], [true, true, true]);
  const own = body(lib, { tiles: 'worksheets, stories', storiesTitle: 'Przygody', storiesText: 'Słuchaj.' }, size(6, 3));
  check('owner’s choice: order, left-out world, own title and sentence', [/data-choose="worksheets,stories"/.test(own), own.includes('Przygody'), own.includes('Słuchaj.'), own.includes('Odkrywaj świat')], [true, true, true, false]);
  const strip = body(lib, {}, size(6, 1));
  check('strip: one line of buttons, no tiles, no items', [/data-choose-size="strip"/.test(strip), count(strip, 'data-choose-tile='), count(strip, 'cg-choose-tile-open'), count(strip, 'data-choose-item=')], [true, 3, 0, 0]);
  const narrow = body(lib, {}, size(2, 3));
  check('narrow block: tiles without quick picks', [count(narrow, 'data-choose-open='), count(narrow, 'data-choose-item=')], [3, 0]);
  const tall = body(lib, {}, size(6, 5), { line: h('p', { 'data-line': '' }, 'kto') });
  check('tall: tiles, quick picks and the learner line', [/data-choose-size="tall"/.test(tall), count(tall, 'data-choose-item='), tall.includes('data-line')], [true, 3, true]);
  const learnerHtml = body(lib, {}, size(6, 5), { learner: fakeLearner({ [`episode:${EP_A}`]: { flow: 'x', step: 'b', visited: [], at: 1, done: true } }) });
  check('progress: a finished story is marked, the count says how many are finished', [/data-choose-item="[^"]+" data-mark="done"/.test(learnerHtml), learnerHtml.includes('ukończone: 1')], [true, true]);
  const none = body(empty.lib, {}, size(6, 3));
  check('empty base: no tiles, one sentence', [count(none, 'data-choose-open='), /data-choose-empty=""/.test(none)], [0, true]);
  const noStories = body(empty.lib, { tiles: 'stories' }, size(6, 1));
  check('empty base, strip: one sentence', /data-choose-empty=""/.test(noStories), true);
  const closed = body(null, {}, size(6, 3));
  check('no access: the "cannot read this base" sentence, nothing else', [/data-choose-closed=""/.test(closed), count(closed, 'data-choose-open=')], [true, 0]);
  const loading = body(undefined, { title: 'Nauka' }, size(6, 3));
  check('opening: heading and loading', [loading.includes('Nauka'), count(loading, 'data-choose-open=')], [true, 0]);
  const world = body(lib, {}, size(6, 3), { initial: { tile: 'world', item: null, direct: false } });
  check('world tile open: the map container with the base’s world view (as a game, full page)', new RegExp(`data-choose-world="${MAP}"`).test(world), true);
}

/* == 6. Im ganzen Fenster ============================================================================================================== */
{
  const full = (open) => draw(h(M.CogitaContext.Provider, { value: ctxValue(lib) }, h(M.ChooseFull, { lib, learner: null, open, title: 'Opowieści', onOpen: () => undefined, onBackItem: () => undefined, onClose: () => undefined })));
  const list = full({ tile: 'stories', item: null, direct: false });
  check('stories open: the list of episodes in a full frame that starts open', [list.startsWith('RENDER ERROR') ? list.slice(0, 300) : 'ok', /data-fullframe="choose-stories" data-fullframe-mode="page"/.test(list), count(list, 'data-ep-item=')], ['ok', true, 2]);
  const item = full({ tile: 'stories', item: EP_A, direct: false });
  /* Der Spieler lädt seine Karten erst im Browser (auf dem Server: „Wczytywanie”) — gezeigt wird er statt der Liste, ohne zweiten Knopf. */
  check('a story from the list: its player instead of the list, inside the frame, without a second full-screen button',
    [item.startsWith('RENDER ERROR') ? item.slice(0, 300) : 'ok', new RegExp(`data-choose-full-item="${EP_A}"`).test(item), count(item, 'data-ep-item='), count(item, 'data-fullframe-open=')], ['ok', true, 0, 0]);
  const sheets = full({ tile: 'worksheets', item: null, direct: false });
  check('worksheets open: the list of worksheets', [count(sheets, 'data-worksheet-open='), sheets.includes('Skały wokół nas')], [1, true]);
  const run = full({ tile: 'worksheets', item: WS, direct: true });
  check('a worksheet directly: its run instead of the list, in the frame', [new RegExp(`data-choose-full-item="${WS}"`).test(run), count(run, 'data-worksheet-open='), count(run, 'data-fullframe-open=')], [true, 0, 0]);
  const gone = full({ tile: 'stories', item: 'deleted-id', direct: false });
  check('an item that no longer exists: the list instead', count(gone, 'data-ep-item='), 2);

  const episode = M.episodesOf(lib).find((e) => e.id === EP_A);
  const player = draw(h(M.CogitaContext.Provider, { value: ctxValue(lib) }, h(M.EpisodePlayer, { episode, mode: 'learn', learner: null })));
  check('episode player everywhere: a full-screen button, the player inside its slot', [player.startsWith('RENDER ERROR') ? player.slice(0, 300) : 'ok', /data-fullframe-open="episode"/.test(player), /data-fullframe="episode" data-fullframe-mode="off"/.test(player)], ['ok', true, true]);
  const sheet = M.readWorksheet(WS, lib.docs('worksheet')[0].data);
  const wsRun = draw(h(M.CogitaContext.Provider, { value: ctxValue(lib) }, h(M.WorksheetRun, { worksheet: sheet, mode: 'learn', learner: null })));
  check('worksheet run everywhere: a full-screen button, the run inside its slot', [/data-fullframe-open="worksheet"/.test(wsRun), /data-fullframe="worksheet" data-fullframe-mode="off"/.test(wsRun)], [true, true]);
  const onStage = draw(h(M.InFullFrame.Provider, { value: true }, h(M.CogitaContext.Provider, { value: ctxValue(lib) }, h(M.EpisodePlayer, { episode, mode: 'present', learner: null }))));
  check('on a stage that is already full (class session): no button, no frame, only the player', [count(onStage, 'data-fullframe'), onStage.startsWith('RENDER ERROR') ? onStage.slice(0, 300) : 'ok'], [0, 'ok']);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
