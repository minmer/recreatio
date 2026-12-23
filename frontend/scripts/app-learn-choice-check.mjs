/**
 * 2026-12-13 — „WYBÓR NAUKI" / WEGE DES LERNENS (Seitenbaustein `cogita-choose`, `pages/parts/choose.tsx`, `chooseViews.tsx`,
 * `chooseEditor.tsx`, `cogita/choose/`) — ohne Browser:
 *   1. die Einstellungen: im Verzeichnis, JSON hin und zurück (die Liste `items` und die alten Kacheln), das Beispiel beschrieben;
 *   2. die Liste der Wege: Zeichenketten und Objekte gemischt, andere Worte für die Arten, Doppelte, Unbrauchbares; die alten Kacheln als Wege;
 *   3. was die Baza bietet (`catalogOf`) und die Wege des Besitzers darin (`resolveWays`): Reihenfolge, „alle", fehlende;
 *   4. Sterne und der nächste Weg (rein);
 *   5. die Tatsachen je Weg aus einer echten Baza (`factsOf`): Türme, Gruppen, Stand je Art, Kenntnis; die Beziehungen und ihre Sätze;
 *   6. gezeichnet (Server) in jeder Grösse — mit und ohne Inhalt, ohne Zugang, fehlende Wege für Schreibende; ⓘ; die Ablage;
 *   7. das ganze Fenster (`ChooseStage`): Leiste, die anderen Wege, verlassen, Inhalt, die Tafel am Ende.
 *   2026-12-21: die vorbereitete Live-Sitzung als vierter Weg — ihre Einstellungen hin und zurück, ihr Stand, im Fenster, ihre Knöpfe.
 *   2026-12-13 (U): die Karte = Zeichen + Titel + EIN Knopf (▶), alles Weitere nur hinter ⓘ; die Leiste oben nur Zeichen (‹, ☰ als
 *   Liste, ×), ohne Reihe der Wege, ohne Namen/Art/Ring als Text. Im echten Browser: `scripts/fullpage-drive.mjs`.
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
export { factsOf, summaryOf } from '${app}cogita/choose/wayFacts';
export { ChooseStage, WayContent, switchItems } from '${app}cogita/choose/ChooseStage';
export { cogitaChoosePart, chooseRead } from '${app}pages/parts/choose';
export { ChooseBody, WayInfoBody, WayInfoActions, relationLines } from '${app}pages/parts/chooseViews';
export { poolOf } from '${app}cogita/play/playModel';
export { sessionConfig } from '${app}pages/parts/chooseViews';
export { Play } from '${app}pages/parts/playViews';
export { partOf, palette } from '${app}pages/parts/registry';
export { partSize } from '${app}pages/part';
export { memoryBase } from '${app}cogita/memoryBase';
export { CogitaContext } from '${app}cogita/ui';
export { InFullFrame } from '${app}ui/FullFrame';
export { holdFullPage, fullPagesOpen, FULL_PAGE_CLASS } from '${app}ui/fullPage';
export { t } from '${app}core/i18n';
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
const okHtml = (html) => (html.startsWith('RENDER ERROR') ? html.slice(0, 400) : 'ok');
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const short = (w) => `${w.kind}:${w.ref}|${w.title}|${w.text}|${w.role}`;

/* == 1. Die Einstellungen ============================================================================================================== */
const part = M.partOf('cogita-choose');
check('the kind is registered and can be added', [part?.kind, M.palette().some((p) => p.kind === 'cogita-choose')], ['cogita-choose', true]);
{
  const items = JSON.stringify([{ item: 'world:@c/mapa', role: 'Najpierw mapa' }, 'episode:@c/ep/a', { item: 'worksheet:@c/ws', title: 'Skały', text: 'Krok po kroku.' }]);
  const RAW = { title: 'Jak chcesz się dziś uczyć?', library: 'lib-1', items, answers: 'area-1', rewards: '@c/punkty' };
  const json = part.json.toJson(RAW);
  check('export: items as a real list, the other keys as strings', [Array.isArray(json.items), json.items.length, json.title, json.rewards], [true, 3, RAW.title, '@c/punkty']);
  check('import ← export: the same table', sorted(part.json.fromJson(json)), sorted(RAW));
  const read = M.chooseRead(part.json.fromJson(json));
  check('read after the round trip: three ways in order with their words', read.ways.map(short), ['world:@c/mapa|||Najpierw mapa', 'episode:@c/ep/a|||', 'worksheet:@c/ws|Skały|Krok po kroku.|']);
  const OLD = { library: 'lib-1', tiles: 'stories, world', view: 'view-1', worldTitle: 'Mapa przygód', worldText: 'Idź dalej.', storiesTitle: 'Przygody', storiesText: 'Słuchaj.' };
  const oldJson = part.json.toJson(OLD);
  check('old tiles: export → import keeps every old key (nothing lost before the editor rewrites it)', sorted(part.json.fromJson(oldJson)), sorted(OLD));
  const oldRead = M.chooseRead(part.json.fromJson(oldJson));
  check('old tiles are read as ways: the owner’s order, the world with its view and words, stories → all episodes with the tile title as role',
    [oldRead.fromOld, oldRead.ways.map(short)], [true, ['episode:*||Słuchaj.|Przygody', 'world:view-1|Mapa przygód|Idź dalej.|']]);
  check('nothing set: the three tiles of the first version (world, all stories, all worksheets)', M.chooseRead({}).ways.map(short), ['world:|||', 'episode:*|||', 'worksheet:*|||']);
  check('items "[]": the owner removed every way — none, and not the old default', [M.chooseRead({ items: '[]' }).ways.length, M.chooseRead({ items: '[]' }).fromOld], [0, false]);
  const described = Object.keys(part.json.keys);
  check('every key of the example is described, and the list inside', [Object.keys(part.json.example).every((k) => described.includes(k)), ['items', 'items[].item', 'items[].role', 'title', 'library', 'answers', 'rewards'].every((k) => described.includes(k))], [true, true]);
  check('the example items name the four kinds', M.readWays(typeof part.json.example.items === 'string' ? part.json.example.items : JSON.stringify(part.json.example.items)).map((w) => w.kind), ['world', 'episode', 'worksheet', 'session']);
  check('the settings of a session are described key by key, without its title and base', [described.includes('items[].settings.towers'), described.includes('items[].settings.rules.scoring.baseCorrect'), described.includes('items[].settings.library'), described.includes('items[].settings.title')], [true, true, false, false]);
  check('missing: without a base it says so; with one nothing', [typeof part.missing({}) === 'string', part.missing({ library: 'x' })], [true, null]);
  check('hasContent: only with a base', [part.hasContent({}), part.hasContent({ library: 'x' })], [false, true]);
  check('sizes: each says what it shows (strip ≠ block ≠ tall)', new Set(['strip', 'block', 'tall'].map((hh) => part.shows(RAW, M.partSize({ colSpan: 6, rowSpan: hh === 'strip' ? 1 : hh === 'block' ? 3 : 5 })))).size, 3);
}

/* == 2. Die Liste der Wege ============================================================================================================== */
check('readWayItem: "kind:ref", "world" alone, aliases (map, story, sheet), objects with words', [
  M.readWayItem('episode:@c/ep/a'), M.readWayItem('world'), M.readWayItem('Map:@v'), M.readWayItem('story:*'), M.readWayItem('sheet:abc'),
  M.readWayItem({ item: 'worksheet:@w', title: ' T ', role: 'R', extra: 1 })
].map(short), ['episode:@c/ep/a|||', 'world:|||', 'world:@v|||', 'episode:*|||', 'worksheet:abc|||', 'worksheet:@w|T||R']);
check('readWayItem: unknown kinds and garbage → null', [M.readWayItem('quiz:@x'), M.readWayItem(''), M.readWayItem(3), M.readWayItem(['episode:x']), M.readWayItem({ title: 'x' })], [null, null, null, null, null]);
check('readWays: a mixed list in order, duplicates once, garbage dropped', M.readWays(JSON.stringify(['worksheet:@w', { item: 'episode:@e', role: 'Najpierw' }, 'EPISODE:@e', 'nope', 7, 'world'])).map(short),
  ['worksheet:@w|||', 'episode:@e|||Najpierw', 'world:|||']);
check('readWays: typed by hand, one per line (not JSON)', M.readWays('world:@v\nepisode:*\n\nworksheet:@w').map(short), ['world:@v|||', 'episode:*|||', 'worksheet:@w|||']);
check('readWays: at most 40', M.readWays(JSON.stringify(Array.from({ length: 50 }, (_, i) => `episode:e${i}`))).length, 40);
{
  const ways = M.readWays(JSON.stringify(['world', { item: 'episode:@e', text: 'Słuchaj.' }]));
  check('wayJson: a bare string without own words, an object with them', ways.map(M.wayJson), ['world', { item: 'episode:@e', text: 'Słuchaj.' }]);
  check('waysStored → readWays: the same ways', M.readWays(M.waysStored(ways)).map(short), ways.map(short));
  check('waysStored: no ways → empty', M.waysStored([]), '');
}
check('readTiles: the first version’s order; nothing usable → all three', [M.readTiles('Worksheets;world\nWORLD foo'), M.readTiles('maps')], [['worksheets', 'world'], ['world', 'stories', 'worksheets']]);

/* -- 2b. Die Sitzung als Weg -- */
{
  const said = ['session', { item: 'session', title: 'Quiz', settings: { title: 'x', library: 'y', towers: ['@c/t1', '@c/t2'], count: 5, modes: 'alone', change: ['count'], rules: { scoring: { baseCorrect: 200 } }, theme: '' } }, 'contest:finał', 'session'];
  const ways = M.readWays(JSON.stringify(said));
  check('a session: several in one module, each with its own name; other words for it', ways.map(M.itemOf), ['session', 'session:2', 'session:finał', 'session:3']);
  check('its settings: flat like those of the module, without title and base', ways[1].settings, { towers: '@c/t1,@c/t2', count: '5', modes: 'alone', change: 'count', rules: '{"scoring":{"baseCorrect":200}}' });
  check('stored: lists, numbers and rules readable again; read → stored → read gives the same', [M.wayJson(ways[1]), M.readWays(M.waysStored(ways))], [
    { item: 'session:2', title: 'Quiz', settings: { towers: ['@c/t1', '@c/t2'], count: 5, modes: 'alone', change: ['count'], rules: { scoring: { baseCorrect: 200 } } } }, ways]);
  check('a new one gets the next free name', [M.sessionRef([]), M.sessionRef(ways), M.sessionRef([{ kind: 'session', ref: '2' }])], ['', '4', '']);
  check('settings belong to a session only', M.readWayItem({ item: 'world', settings: { count: 3 } }).settings, undefined);
}

/* == 3. Eine Baza mit allem ============================================================================================================ */
const question = (ref, prompt, about, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt, options: ['a', 'b'], correct: [0], about, ...more } });
const base = {
  format: 'recreatio.cogita.course',
  kinds: [{ ref: '@c/k/temat', name: 'Temat', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] }],
  entities: [
    { ref: '@c/t1', kinds: ['@c/k/temat'], data: { nazwa: 'Wapień' } },
    { ref: '@c/t2', kinds: ['@c/k/temat'], data: { nazwa: 'Jaskinia' } },
    { ref: '@c/t3', kinds: ['@c/k/temat'], data: { nazwa: 'Stalaktyt' } },
    question('@c/q1', 'Z czego jest wapień?', ['@c/t1'], { group: 'wapien' }),
    question('@c/q2', 'Gdzie są nacieki?', ['@c/t2'], { group: 'nacieki' }),
    question('@c/q3', 'Jak rośnie stalaktyt?', ['@c/t3'], { group: 'stalaktyt' })
  ],
  views: [
    { ref: '@c/klasa', name: 'Klasa 2b', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@c/k/temat' } }], landscape: { style: 'world' }, forClass: 'area-2b' },
    { ref: '@c/mapa', name: 'Mapa', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@c/k/temat' } }], landscape: { style: 'world' } }
  ],
  episodes: [
    { ref: '@c/ep/a', name: 'Wyprawa do jaskini', kind: 'story', segments: [{ id: 'a', name: 'Wejście', links: { groups: ['wapien'] } }, { id: 'b', name: 'Komora', links: { groups: ['nacieki'] } }] },
    { ref: '@c/ep/b', name: 'Powrót', kind: 'story', segments: [{ id: 'a', name: 'Droga' }] }
  ],
  worksheets: [{ ref: '@c/ws', name: 'Skały wokół nas', subject: 'geografia', phases: [{ id: 'p1', name: 'Rozgrzewka', purpose: 'review', tasks: [{ id: 't1', title: 'Wapień', final: '@c/q1' }, { id: 't2', title: 'Stalaktyt', final: '@c/q3' }] }] }]
};
const made = await M.memoryBase(base);
if ('error' in made) throw new Error(made.error);
const lib = made.lib;
const empty = await M.memoryBase({ format: 'recreatio.cogita.course', kinds: base.kinds, entities: base.entities.slice(0, 2) });
if ('error' in empty) throw new Error(empty.error);
const EP_A = lib.docs('episode').find((d) => d.data.name === 'Wyprawa do jaskini')?.id;
const EP_B = lib.docs('episode').find((d) => d.data.name === 'Powrót')?.id;
const WS = lib.docs('worksheet')[0]?.id;
const MAP = lib.docs('view').find((d) => d.data.name === 'Mapa')?.id;
const KLASA = lib.docs('view').find((d) => d.data.name === 'Klasa 2b')?.id;
check('fixture: two episodes, one worksheet, two views', [typeof EP_A, typeof EP_B, typeof WS, typeof MAP, typeof KLASA], ['string', 'string', 'string', 'string', 'string']);
const catalog = M.catalogOf(lib);
check('catalogOf: the world view first, the class sub-world flagged; episodes and worksheets with lasting names',
  [catalog.world.map((w) => `${w.name}:${w.isWorld}:${w.forClass === true}`), catalog.episode.map((e) => e.ref).sort(), catalog.worksheet.map((w) => w.ref)],
  [['Mapa:true:false', 'Klasa 2b:false:true'], ['c/ep/a', 'c/ep/b'], ['c/ws']]);
check('refFor: the lasting name with @', M.refFor(catalog.worksheet[0]), '@c/ws');
check('isWorldData: a world view yes; a landscape, a class sub-world, garbage no',
  [M.isWorldData({ landscape: { style: 'world' } }), M.isWorldData({ landscape: {} }), M.isWorldData({ landscape: { style: 'world' }, forClass: 'area-x' }), M.isWorldData(null)], [true, false, false, false]);
check('findItem: by @name, by id, "world" alone = the base’s world map (never the class one)',
  [M.findItem(catalog, 'episode', '@c/ep/a')?.id, M.findItem(catalog, 'worksheet', WS)?.id, M.findItem(catalog, 'world', '')?.id, M.findItem(catalog, 'episode', '@nope')], [EP_A, WS, MAP, undefined]);
{
  const settings = M.readWays(JSON.stringify(['worksheet:@c/ws', { item: 'episode:@c/ep/b', role: 'Na koniec' }, 'world', 'episode:*', 'episode:@c/ep/gone', 'world:@c/klasa']));
  const r = M.resolveWays(settings, catalog);
  check('resolveWays: the owner’s order — worksheet, story, map, then "all stories" without the one already there; a class view named directly stays',
    r.ways.map((w) => w.key), [`worksheet:${WS}`, `episode:${EP_B}`, `world:${MAP}`, `episode:${EP_A}`, `world:${KLASA}`]);
  check('resolveWays: the role stays with its way; "*" gives its own setting', [r.ways[1].setting.role, r.ways[3].setting.ref], ['Na koniec', '*']);
  check('resolveWays: a way that no longer exists is reported (with its place), never shown', r.missing.map((m) => `${m.at}:${m.reason}:${m.setting.ref}`), ['4:gone:@c/ep/gone']);
  const none = M.resolveWays(M.readWays('["world","episode:*","worksheet:*"]'), M.catalogOf(empty.lib));
  check('resolveWays: a base with nothing of a kind → "none" for each', [none.ways.length, none.missing.map((m) => `${m.setting.kind}:${m.reason}`)], [0, ['world:none', 'episode:none', 'worksheet:none']]);
}

/* == 4. Sterne und der nächste Weg ===================================================================================================== */
const P = (o = {}) => ({ started: false, done: false, share: 0, at: 0, know: null, ...o });
check('starsOf: map — started 1, half its questions 2, every tower 3', [M.starsOf('world', P()), M.starsOf('world', P({ started: true, share: 0.2 })), M.starsOf('world', P({ started: true, share: 0.5 })), M.starsOf('world', P({ started: true, done: true, share: 1 }))], [0, 1, 2, 3]);
check('starsOf: a live session like the map', [M.starsOf('session', P({ started: true, share: 0.2 })), M.starsOf('session', P({ started: true, share: 0.6 })), M.starsOf('session', P({ started: true, done: true, share: 0.9 }))], [1, 2, 3]);
check('starsOf: story/worksheet — started 1, done 2, done and topics known 3 (no topics: done = 3)',
  [M.starsOf('episode', P({ started: true })), M.starsOf('episode', P({ started: true, done: true, know: 0.5 })), M.starsOf('episode', P({ started: true, done: true, know: 0.9 })), M.starsOf('worksheet', P({ started: true, done: true }))], [1, 2, 3, 3]);
{
  const W = (kind, o) => ({ kind, progress: P(o) });
  check('nextWay: nothing started → the first way in order', M.nextWay([W('episode'), W('world'), W('worksheet')]), { index: 0, why: 'start' });
  check('nextWay: a started, unfinished story wins (the most recent)', M.nextWay([W('episode', { started: true, at: 5 }), W('worksheet', { started: true, at: 9 }), W('world')]), { index: 1, why: 'continue' });
  check('nextWay: a worksheet whose topics are not known yet waits — the map first ("prepare")', M.nextWay([W('worksheet', { know: 0.2 }), W('world', { started: true, share: 0.3 })]), { index: 1, why: 'prepare' });
  check('nextWay: a worksheet whose topics are known → "apply"', M.nextWay([W('world', { started: true, share: 0.6 }), W('worksheet', { know: 0.7 })]), { index: 1, why: 'apply' });
  check('nextWay: everything started and done, the map not → "review"', M.nextWay([W('episode', { started: true, done: true, know: 1 }), W('world', { started: true, share: 0.7 })]), { index: 1, why: 'review' });
  check('nextWay: all done, one with 2 stars → "improve"; all three stars → null',
    [M.nextWay([W('episode', { started: true, done: true, know: 0.3 })]), M.nextWay([W('episode', { started: true, done: true, know: 1 })])], [{ index: 0, why: 'improve' }, null]);
  check('nextWay: a live session waits until half of its questions are known, then it is the next; never "continue"', [
    M.nextWay([W('session', { know: 0.1 }), W('episode')]), M.nextWay([W('session', { know: 0.7 }), W('episode')]), M.nextWay([W('session', { know: 0.1 }), W('world', { started: true, share: 0.2 })]),
    M.nextWay([W('session', { know: 0 }), W('episode', { started: true, done: true, know: 1 })]), M.nextWay([W('session', { started: true, share: 0.2 }), W('episode', { started: true, at: 3 })])
  ], [{ index: 1, why: 'start' }, { index: 0, why: 'apply' }, { index: 1, why: 'review' }, { index: 0, why: 'start' }, { index: 1, why: 'continue' }]);
  check('nextWay: skip (the way just finished) is never suggested', M.nextWay([W('episode'), W('worksheet')], 0), { index: 1, why: 'start' });
}
{
  const T = (towers, groups = []) => ({ towers: new Set(towers), groups: new Set(groups) });
  const topics = [T(['a', 'b', 'c', 'd']), T(['a', 'b']), T(['c']), T([], ['g1']), T([], ['g1', 'g2'])];
  const kinds = ['world', 'episode', 'worksheet', 'episode', 'worksheet'];
  check('relationsOf (map): shared towers out of the map’s towers; ways without towers have no tower relation',
    M.relationsOf(topics, kinds, 0).map((r) => `${r.other}:${r.by}:${r.shared}/${r.total}`), ['1:towers:2/4', '2:towers:1/4']);
  check('relationsOf (story): to the map with its total, to the worksheet plain (0 shared)', M.relationsOf(topics, kinds, 1).map((r) => `${r.other}:${r.by}:${r.shared}/${r.total}`), ['0:towers:2/4', '2:towers:0/0']);
  check('relationsOf: without towers, by shared groups', M.relationsOf(topics, kinds, 3).map((r) => `${r.other}:${r.by}:${r.shared}`), ['4:groups:1']);
}

/* == 5. Die Tatsachen je Weg =========================================================================================================== */
const cardSet = await lib.cards();
const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 13, 12);
/** Ein Lernender: Stellen und Antworten (`known`: diese Karten sitzen — viele richtige Antworten über Wochen). */
const fakeLearner = (positions, known = []) => {
  const right = Array.from({ length: 8 }, (_, i) => ({ at: NOW - (60 - i * 8) * DAY, correctness: 1 }));
  const knownKeys = new Set(cardSet.cards.filter((c) => known.some((k) => c.entity === k || (c.about ?? []).includes(k))).map((c) => c.key));
  return {
    progress: { positions: new Map(Object.entries(positions)), values: {} },
    marks: (key) => (knownKeys.has(key) ? right : []),
    subscribe: () => () => undefined
  };
};
const idOf = (ref) => lib.byImportRef(ref.slice(1), 'entity')?.id;
const T1 = idOf('@c/t1');
const T2 = idOf('@c/t2');
const T3 = idOf('@c/t3');
const ways = M.resolveWays(M.readWays(JSON.stringify(['world', 'episode:@c/ep/a', 'worksheet:@c/ws', 'episode:@c/ep/b'])), catalog).ways;
{
  const f = M.factsOf(lib, ways, cardSet, null, NOW);
  check('factsOf: the map has the three topics as towers and three questions', [f[0].size.towers, f[0].size.questions, f[0].towersKnown], [3, 3, 0]);
  check('factsOf: the story touches the towers of its linked groups (Wapień, Jaskinia), the worksheet those of its tasks (Wapień, Stalaktyt)',
    [[...f[1].topics.towers].sort(), [...f[2].topics.towers].sort()], [[T1, T2].sort(), [T1, T3].sort()]);
  check('factsOf: sizes — the story 2 parts, the worksheet 1 phase / 2 tasks; the story without links touches nothing',
    [f[1].size.segments, f[2].size.phases, f[2].size.tasks, f[3].topics.towers.size], [2, 1, 2, 0]);
  check('factsOf: nothing started, no stars', f.map((x) => `${x.progress.started}:${x.stars}`), ['false:0', 'false:0', 'false:0', 'false:0']);
  const learner = fakeLearner({
    [`episode:${EP_A}`]: { flow: `episode:${EP_A}`, step: 'b', visited: ['a', 'b'], at: NOW - DAY, done: true },
    [`worksheet:${WS}`]: { flow: `worksheet:${WS}`, step: 't2', visited: ['t1'], at: NOW - 2 * DAY }
  }, [T1, T2]);
  const g = M.factsOf(lib, ways, cardSet, learner, NOW);
  check('progress per kind — map: 2 of 3 towers known, ring ⅔, 2 stars', [g[0].towersKnown, Math.round(g[0].progress.share * 100), g[0].stars, g[0].progress.started], [2, 67, 2, true]);
  check('progress per kind — story: finished, its topics known → 3 stars', [g[1].progress.done, g[1].progress.know, g[1].stars], [true, 1, 3]);
  check('progress per kind — worksheet: 1 of 2 tasks solved, ring ½, 1 star, half its topics known', [g[2].tasksDone, g[2].progress.share, g[2].stars, g[2].progress.know], [1, 0.5, 1, 0.5]);
  check('progress per kind — the other story: new', [g[3].progress.started, g[3].stars], [false, 0]);
  check('nextWay on real facts: continue the started worksheet', M.nextWay(g.map((x) => ({ kind: x.way.kind, progress: x.progress }))), { index: 2, why: 'continue' });
  const s = M.summaryOf(g, cardSet, learner, NOW);
  check('summaryOf: 3 topics, ⅔ known, stars 6 of 12, one way complete', [s.towers, Math.round(s.know * 100), s.stars, s.maxStars, s.complete], [3, 67, 6, 12, 1]);
  const lines = M.relationLines(M.t, g, 1);
  check('relation texts (story): to the map "2 of 3 topics", to the worksheet "1 shared topic", to the other story "nothing in common"',
    [lines.map((l) => `${l.other}:${l.shared}`), lines[0].text, lines[1].text, lines.length],
    [['0:2', '2:1'], 'Ćwiczy 2 z 3 tematów mapy „Mapa”.', 'Ma 1 wspólny temat z kartą pracy „Skały wokół nas” — tam go stosujesz.', 2]);
  check('relation texts (map): from the map’s side the story trains 2 of its 3 topics', M.relationLines(M.t, g, 0)[0].text, 'Opowieść „Wyprawa do jaskini” ćwiczy 2 z 3 tematów tej mapy.');
  check('factsOf without cards: no topics yet, positions already count', M.factsOf(lib, ways, null, learner, NOW).map((x) => `${x.topics.towers.size}:${x.progress.started}`), ['0:false', '0:true', '0:true', '0:false']);
  globalThis.__g = g;
  globalThis.__learner = learner;
}

/* -- 5b. Die Sitzung: ihre Fragen, ihr Stand, ihre Beziehungen -- */
{
  const ws = M.resolveWays(M.readWays(JSON.stringify(['world', { item: 'session', title: 'Quiz', settings: { towers: ['@c/t1', '@c/t2'], count: 1 } }])), catalog).ways;
  const config = M.sessionConfig(ws[1], 'lib-1');
  check('its settings as the module "cogita-play" has them, with the title of the way and the base of the module', [ws[1].key, config.title, config.library, config.count, config.towers], ['session:', 'Quiz', 'lib-1', 1, ['@c/t1', '@c/t2']]);
  const pool = await M.poolOf(lib, config, '');
  const pools = new Map([[ws[1].key, { cards: pool.cards, count: config.count }]]);
  const at = (learner) => M.factsOf(lib, ws, cardSet, learner, NOW, pools)[1];
  const fresh = at(null);
  check('its towers, its questions per round, new', [fresh.size.towers, fresh.size.questions, fresh.progress.started, fresh.progress.know, fresh.stars], [2, 1, false, 0, 0]);
  const half = at(fakeLearner({}, [T1]));
  const full = at(fakeLearner({}, [T1, T2]));
  check('half of its questions known: 2 stars; all: done, 3 stars', [half.progress.share, half.stars, full.progress.done, full.stars], [0.5, 2, true, 3]);
  const both = M.factsOf(lib, ws, cardSet, null, NOW, pools);
  check('relations and the map', [M.relationLines(M.t, both, 1)[0].text, M.relationLines(M.t, both, 0)[0].text], ['Pyta o 2 z 3 tematów mapy „Mapa”.', 'Sesja na żywo „Quiz” pyta o 2 z 3 tematów tej mapy.']);
  check('still loading (no pool yet): no topics, nothing breaks', M.factsOf(lib, ws, cardSet, null, NOW)[1].topics.towers.size, 0);
  globalThis.__pools = pools;
}

/* == 6. Gezeichnet ===================================================================================================================== */
const ctxValue = (l) => ({ lib: l, name: 'Podgląd', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' });
const size = (colSpan, rowSpan) => M.partSize({ colSpan, rowSpan });
const ITEMS = JSON.stringify([{ item: 'world', role: 'Odkrywaj' }, 'episode:@c/ep/a', 'worksheet:@c/ws']);
const body = (l, config, s, more = {}) => draw(h(M.ChooseBody, {
  config: M.chooseRead({ library: 'lib-1', ...config }), ctx: { moduleId: 'mod-123456', size: s, ...(more.whole ? { whole: true } : {}) }, lib: l, cg: l == null ? null : ctxValue(l),
  learner: more.learner ?? null, cards: more.cards === undefined ? cardSet : more.cards, line: more.line ?? null, initial: more.initial ?? null, writes: more.writes ?? false
}));
{
  const block = body(lib, { items: ITEMS }, size(6, 3));
  check('block: no render error', okHtml(block), 'ok');
  check('block: three ways in the owner’s order, each a card with the kind sign, ring, ONE go button (▶) and ⓘ; no stars before starting', [
    /data-choose="world,episode,worksheet"/.test(block), /data-choose-size="block"/.test(block), count(block, 'data-way-kind='), count(block, 'class="cg-way-icon"'), count(block, 'data-way-go='), count(block, 'data-way-info-open='), count(block, 'data-way-ring='), count(block, 'data-way-stars=')
  ], [true, true, 3, 3, 3, 3, 4, 0]);
  const cardsOnly = block.slice(block.indexOf('cg-ways-grid'));
  check('block: per card exactly two buttons (▶ and ⓘ) — the go button carries its words as label', [count(cardsOnly, '<button'), /aria-label="Zacznij: Skały wokół nas"/.test(cardsOnly)], [6, true]);
  check('block: role, label and kind only as signs (title / label), the details NOT on the card (sentence, state, relation, „why next")', [
    /title="Odkrywaj"/.test(block), /title="Droga 2"/.test(block), /aria-label="Karta pracy"/.test(block), block.includes('Czytaj albo słuchaj'), count(block, 'data-way-state'), count(block, 'data-way-rel-line'), count(block, 'class="cg-way-why"')
  ], [true, true, true, false, 0, 0, 0]);
  check('block: the next way is marked (its ▶ says why in the tooltip); the overview above as signs and numbers', [/data-way-next="start"/.test(block), /data-choose-next="world:/.test(block), /data-choose-summary="/.test(block), /data-choose-stars="0"/.test(block), /data-choose-next-go="world:/.test(block)], [true, true, true, true, true]);
  const withSession = draw(h(M.ChooseBody, { config: M.chooseRead({ library: 'lib-1', items: JSON.stringify(['world', { item: 'session', title: 'Quiz', text: 'Zagraj!', settings: { towers: ['@c/t1', '@c/t2'] } }]) }), ctx: { moduleId: 'mod-123456', size: size(6, 3) }, lib, cg: ctxValue(lib), learner: null, cards: cardSet, line: null, sessionPools: globalThis.__pools }));
  check('a session among the ways: its card with title and sign, "Graj" on its button', [okHtml(withSession), /data-choose="world,session"/.test(withSession), /data-way-kind="session"/.test(withSession), /aria-label="Graj: Quiz"/.test(withSession), /aria-label="Sesja na żywo"/.test(withSession)], ['ok', true, true, true, true]);
  const strip = body(lib, { items: ITEMS }, size(6, 1));
  check('strip: one line of chips (number, sign, title, ring — one per way), no cards, no overview, no label words', [/data-choose-size="strip"/.test(strip), count(strip, 'data-way-open='), count(strip, 'data-way-go='), count(strip, 'data-choose-summary'), count(strip, 'class="cg-way-chip-n"'), count(strip, '>Droga ')], [true, 3, 0, 0, 3, 0]);
  const narrow = body(lib, { items: ITEMS }, size(2, 3));
  check('narrow block: the same small cards, without the overview', [count(narrow, 'data-way-go='), count(narrow, 'data-choose-summary')], [3, 0]);
  const learnerHtml = body(lib, { items: ITEMS }, size(6, 5), { learner: globalThis.__learner, line: h('p', { 'data-line': '' }, 'kto') });
  check('tall: no relation lines (they are in ⓘ), the learner line, stars on the cards, states only as tooltips', [
    /data-choose-size="tall"/.test(learnerHtml), count(learnerHtml, 'data-way-rel-line='), learnerHtml.includes('data-line'), /title="Ukończona"/.test(learnerHtml), /title="rozwiązane zadania: 1 z 2"/.test(learnerHtml), /data-choose-stars="6"/.test(learnerHtml), count(learnerHtml, 'data-way-stars=') > 0
  ], [true, 0, true, true, true, true, true]);
  check('tall with progress: ▶ says Dalej / Jeszcze raz (as label); „Powtórka” moved from the card into ⓘ', [count(learnerHtml, 'data-way-revision='), /aria-label="Jeszcze raz: /.test(learnerHtml), /aria-label="Dalej: /.test(learnerHtml)], [0, true, true]);
  const own = body(lib, { items: JSON.stringify([{ item: 'worksheet:@c/ws', text: 'Krok po kroku.' }]) }, size(6, 5));
  const ownBlock = body(lib, { items: JSON.stringify([{ item: 'worksheet:@c/ws', text: 'Krok po kroku.' }]) }, size(6, 3));
  check('the owner’s own sentence: on the card only when tall, otherwise in ⓘ', [own.includes('Krok po kroku.'), ownBlock.includes('Krok po kroku.')], [true, false]);
  const oldOnes = body(lib, { tiles: 'worksheets, stories' }, size(6, 3));
  check('old tiles on a page: worksheets then every story, as ways', /data-choose="worksheet,episode,episode"/.test(oldOnes), true);
  const many = body(lib, {}, size(6, 3));
  check('nothing set: the map, both stories, the worksheet', /data-choose="world,episode,episode,worksheet"/.test(many), true);
  const none = body(empty.lib, {}, size(6, 3));
  check('empty base: no ways, the "nothing here" sentence', [count(none, 'data-way='), /data-choose-empty=""/.test(none), none.includes('nie ma mapy świata')], [0, true, true]);
  const noWays = body(lib, { items: '[]' }, size(6, 1));
  check('all ways removed: the "no way chosen" sentence', [/data-choose-empty=""/.test(noWays), noWays.includes('nie wybrano')], [true, true]);
  const gone = JSON.stringify(['episode:@c/ep/gone', 'worksheet:@c/ws']);
  const reader = body(lib, { items: gone }, size(6, 3));
  const writer = body(lib, { items: gone }, size(6, 3), { writes: true });
  check('a way that no longer exists: readers see only the rest, writers also a note', [count(reader, 'data-way-kind='), count(reader, 'data-choose-missing'), count(writer, 'data-choose-missing-at='), writer.includes('@c/ep/gone')], [1, 0, 1, true]);
  const closed = body(null, {}, size(6, 3));
  check('no access: the "cannot read this base" sentence, nothing else', [/data-choose-closed=""/.test(closed), count(closed, 'data-way=')], [true, 0]);
  const loading = body(undefined, { title: 'Nauka' }, size(6, 3));
  check('opening: heading and loading', [loading.includes('Nauka'), count(loading, 'data-way=')], [true, 0]);
  const noCards = body(lib, { items: ITEMS }, size(6, 3), { cards: null });
  check('cards still loading: the ways already stand', [okHtml(noCards), count(noCards, 'data-way-kind=')], ['ok', 3]);
  const docked = body(lib, { items: ITEMS }, size(6, 3), { initial: { key: `episode:${EP_A}`, stage: false } });
  check('a story left open: the dock „Wróć na pełny ekran” under the cards', [new RegExp(`data-way-dock="episode:${EP_A}"`).test(docked), count(docked, 'data-way-dock-open=')], [true, 1]);
  const mapLeft = body(lib, { items: ITEMS }, size(6, 3), { initial: { key: `world:${MAP}`, stage: false } });
  check('the map never docks', count(mapLeft, 'data-way-dock='), 0);
}
{
  const g = globalThis.__g;
  const info = draw(h(M.WayInfoBody, { facts: g, i: 1 }));
  check('ⓘ: what it is, what you do, its size, relations (the story without topics has none), "all answers count", own progress', [
    okHtml(info), info.includes('Opowieść do czytania'), /data-way-info-size=""/.test(info), info.includes('2 części'), count(info, 'data-way-rel='), /data-way-info-same=""/.test(info), info.includes('Droga 2 z 4'), /data-way-stars="3"/.test(info)
  ], ['ok', true, true, true, 2, true, true, true]);
  const lone = draw(h(M.WayInfoBody, { facts: [g[3]], i: 0 }));
  check('ⓘ of a single way: no relation section, no "same knowledge" sentence', [count(lone, 'data-way-rel='), count(lone, 'data-way-info-same')], [0, 0]);
  const withNext = draw(h(M.WayInfoBody, { facts: g, i: 1, next: 'continue' }));
  check('ⓘ holds what the card no longer says: the sentence of the kind, why it is next, the state', [info.includes('Czytaj albo słuchaj'), /data-way-info-says/.test(info), /data-way-info-next="continue"/.test(withNext), count(info, 'data-way-info-next')], [true, true, true, 0]);
  const acts = draw(h(M.WayInfoActions, { f: g[1], onOpen: () => undefined }));
  const actsWs = draw(h(M.WayInfoActions, { f: g[2], onOpen: () => undefined }));
  check('ⓘ actions: go, and „Powtórka” for the finished story (only there)', [count(acts, 'data-way-info-go'), count(acts, 'data-way-revision='), count(actsWs, 'data-way-revision=')], [1, 1, 0]);
  const mapInfo = draw(h(M.WayInfoBody, { facts: g, i: 0 }));
  check('ⓘ of the map: its towers and questions', [mapInfo.includes('3 wieże'), mapInfo.includes('3 pytania')], [true, true]);
}

/* == 7. Das ganze Fenster ============================================================================================================== */
{
  const g = globalThis.__g;
  const stage = (index, more = {}) => draw(h(M.CogitaContext.Provider, { value: ctxValue(lib) }, h(M.ChooseStage, {
    facts: g, index, leaving: false, bodyRef: () => undefined, onLeave: () => undefined, onSwitch: () => undefined, finish: more.finish ?? null, onFinishClose: () => undefined,
    rules: null, learner: null, inline: more.inline ?? h('p', { 'data-inline': '' }, 'treść')
  })));
  const s = stage(2);
  /* 2026-12-23 (STAGE, order C.5.9) — the way is a place of the ONE stage (`ui/stage/`): the dialog, ‹, the name (below it where it
     lies) and ⛶ are the stage's, one header for every place; the way's own rail and its × are gone; its switcher stands in the place's
     slot of that header. Without a DOM no stage exists, so the header is read from its source; the real browser checks it in
     fullpage-drive.mjs (6) and app-world-stage-check.mjs. */
  const { readFileSync: readSrc } = await import('node:fs');
  const srcOf = (p) => readSrc(join(process.cwd(), 'src/app', p), 'utf8');
  const wayStageSrc = srcOf('cogita/choose/ChooseStage.tsx');
  const chromeSrc = srcOf('ui/stage/StageChrome.tsx');
  const storeSrc = srcOf('ui/stage/stageStore.ts');
  check('stage: no render error, the open way as the body of its place; the dialog is the one stage (role dialog, aria-modal), no own rail', [
    okHtml(s), new RegExp(`data-choose-stage="worksheet:${WS}"`).test(s), /role="dialog"/.test(s), s.includes('data-stage-rail'),
    /root\.setAttribute\('role', 'dialog'\)/.test(storeSrc) && /root\.setAttribute\('aria-modal', 'true'\)/.test(storeSrc)
  ], ['ok', true, false, false, true]);
  check('stage top: only signs — the stage’s ‹ and name (where it lies below), the way’s switcher (one menu button, only with several ways) in the place’s slot; no ×, no kind/label/ring/stars, no row of ways', [
    count(chromeSrc, 'data-stage-back='), /<h2 id="wk-stage-name"[^>]*data-stage-name=/.test(chromeSrc), /data-stage-where=/.test(chromeSrc),
    /facts\.length > 1 && entry\.slot !== null && createPortal\(\s*<span className="cg-stage-switch" data-stage-ways=\{facts\.length\}>\s*<MenuButton /.test(wayStageSrc),
    count(wayStageSrc, '<MenuButton'), /entry\.slot\s*\)/.test(wayStageSrc), /data-stage-x|data-stage-leave|data-way-ring|data-way-stars|data-stage-way=/.test(wayStageSrc + chromeSrc)
  ], [1, true, true, true, 1, true, false]);
  const switched = [];
  const items = M.switchItems(M.t, g, 2, (key) => switched.push(key));
  items[2].onSelect();
  items[0].onSelect();
  check('stage switcher list: every way (number · title, kind sign), the open one checked; choosing another switches', [
    /data-stage-ways=\{facts\.length\}/.test(wayStageSrc), items.length, items[2].label, items.filter((x) => x.checked).length, items[2].checked, items.map((x) => x.icon), switched
  ], [true, 4, '3 · Skały wokół nas', 1, true, ['map', 'book', 'task', 'book'], [g[0].way.key]]);
  check('stage body: the content inside, the kind as class (theme colour)', [/data-stage-body=""/.test(s), s.includes('data-inline'), /class="cg-stage is-worksheet"/.test(s)], [true, true, true]);
  const single = draw(h(M.ChooseStage, { facts: [g[0]], index: 0, leaving: false, bodyRef: () => undefined, onLeave: () => undefined, onSwitch: () => undefined, finish: null, onFinishClose: () => undefined, rules: null, learner: null, inline: null }));
  check('stage with one way: no switcher', [count(single, 'data-stage-ways'), count(single, 'aria-haspopup')], [0, 0]);
  const before = { ...g[1], stars: 1, progress: { ...g[1].progress, done: false, know: 0.5 } };
  const fin = stage(1, { finish: { key: g[1].way.key, before, after: g[1], next: { key: g[2].way.key, why: 'continue' } } });
  check('finish panel: title, +2 stars (new ones marked), knowledge gained, next way, stay', [
    /data-stage-finish="episode:/.test(fin), fin.includes('Opowieść ukończona!'), fin.includes('+2 gwiazdki'), count(fin, 'is-new'), /data-stage-gain="know"/.test(fin), new RegExp(`data-stage-finish-next="worksheet:${WS}"`).test(fin), count(fin, 'data-stage-finish-stay=')
  ], [true, true, true, 2, true, true, 1]);
  const content = (way) => draw(h(M.InFullFrame.Provider, { value: true }, h(M.CogitaContext.Provider, { value: ctxValue(lib) }, h(M.WayContent, { lib, learner: null, way, revision: false, onClose: () => undefined }))));
  const ep = content(g[1].way);
  const ws = content(g[2].way);
  const lost = content({ ...g[2].way, id: 'deleted-id' });
  check('content: the story player and the worksheet run inside the stage, without their own full-screen button', [
    okHtml(ep), new RegExp(`data-choose-full-item="${EP_A}"`).test(ep), okHtml(ws), new RegExp(`data-choose-full-item="${WS}"`).test(ws), count(ep + ws, 'data-fullframe-open=') === 0
  ], ['ok', true, 'ok', true, true]);
  check('content: a way that is gone says so', lost.includes('Tej drogi nie ma już'), true);
}

/* == 8. Nur der Weg: die App dahinter tritt zurück (`ui/fullPage.ts`) ================================================================== */
/* Ohne Browser ein kleines Dokument: `#root` (die App), der Fokus, die Klassen am Dokument. Im echten Browser prüft dasselbe
   `scripts/fullpage-drive.mjs` (Seitenleiste verdeckt, Bühne im Portal an <body>, Dialog und Meldung darüber). */
{
  const { readFileSync } = await import('node:fs');
  class El {
    constructor(parent = null) { this.attrs = new Map(); this.parent = parent; this.isConnected = true; }
    hasAttribute(k) { return this.attrs.has(k); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    removeAttribute(k) { this.attrs.delete(k); }
    contains(x) { for (let at = x; at !== null; at = at.parent) if (at === this) return true; return false; }
    focus() { fakeDoc.activeElement = this; }
  }
  const classes = new Set();
  const root = new El();
  const cardButton = new El(root);
  const fakeDoc = { activeElement: cardButton, getElementById: (id) => (id === 'root' ? root : null), documentElement: { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } } };
  const hadDoc = 'document' in globalThis;
  globalThis.document = fakeDoc;
  globalThis.HTMLElement = El;
  try {
    const state = () => [M.fullPagesOpen(), root.getAttribute('inert'), root.getAttribute('aria-hidden'), classes.has(M.FULL_PAGE_CLASS)];
    check('full page: nothing open — the app as it is', state(), [0, null, null, false]);
    const outer = M.holdFullPage();
    const stageHead = new El();
    stageHead.focus();
    check('full page open (the stage): the app is inert, hidden from screen readers, the document marked', state(), [1, '', 'true', true]);
    const inner = M.holdFullPage();
    check('a second full page inside (a frame in the stage): counted, the app stays back', state(), [2, '', 'true', true]);
    inner();
    inner();
    check('the inner one closes (twice — once counts): the app stays back while the stage stands', state(), [1, '', 'true', true]);
    outer();
    check('the last one closes: the app comes back, the mark is gone', state(), [0, null, null, false]);
    check('…and the focus returns to where it was in the app (the way’s button)', fakeDoc.activeElement === cardButton, true);
    root.setAttribute('aria-hidden', 'false');
    const again = M.holdFullPage();
    again();
    check('an own aria-hidden of the app is restored, not removed', root.getAttribute('aria-hidden'), 'false');
  } finally {
    if (!hadDoc) delete globalThis.document;
    delete globalThis.HTMLElement;
  }
  const css = (p) => readFileSync(join(process.cwd(), 'src/app', p), 'utf8');
  const parts = css('ui/components.css');
  check('CSS: while a full page stands the app (#root) is invisible and the page does not scroll',
    [/html\.wk-fullpage-open #root \{ visibility: hidden;/.test(parts), /html\.wk-fullpage-open, html\.wk-fullpage-open body \{ overflow: hidden; \}/.test(parts)], [true, true]);
  const personal = css('styles/personal.css');
  const toastZ = Number(css('ui/tokens.css').match(/--wk-z-toast: (\d+);/)?.[1]);
  const hostZ = Number(personal.match(/\.wk-root\.wk-portal \{ position: relative; z-index: (\d+);/)?.[1]);
  check('CSS: portal hosts at <body>; the toast host above every other (stage, frame, dialogs)',
    [/\.wk-root\.wk-portal\.is-top \{ z-index: var\(--wk-z-toast\); \}/.test(personal), toastZ > hostZ], [true, true]);
  const chooseCss = css('cogita/choose/choose.css');
  const railRule = chooseCss.match(/\.cg-stage > \.cg-stage-rail \{([^}]*)\}/)?.[1] ?? '';
  check('CSS: the stage’s rail is its own (`.cg-stage > .cg-stage-rail`), one row that never wraps or scrolls sideways; no old top bar / row of ways',
    [railRule !== '', /flex-wrap|overflow-x/.test(railRule), /cg-stage-top|cg-stage-ways|cg-stage-way\b/.test(chooseCss)], [true, false, false]);
  check('CSS: a worksheet on the stage does not scroll the stage — its own column does (the tab bar below, never over it)',
    /\.cg-stage-body\.is-worksheet \{ padding: 0; overflow: hidden; \}/.test(chooseCss), true);
  const src = (p) => readFileSync(join(process.cwd(), 'src/app', p), 'utf8');
  /* 2026-12-23 (STAGE) — the ONE stage holds the full page (`stageStore.ts`) and hangs at <body>; the way, the frame and a dialog's full window are its places. */
  check('the stage holds the full page and hangs at <body>; the way, the frame and a dialog’s full window are its places; toasts at <body> too',
    [/holdFullPage\(\)/.test(src('ui/stage/stageStore.ts')), /document\.body\.appendChild\(host\)/.test(src('ui/stage/stageStore.ts')),
      /useStagePlace\(/.test(src('cogita/choose/ChooseStage.tsx')) && /createPortal\(stage, entry\.body\)/.test(src('cogita/choose/ChooseStage.tsx')),
      /useStagePlace\(/.test(src('ui/FullFrame.tsx')), /usePortal\(true\)/.test(src('ui/dialogs.tsx')), /useStagePlace\(/.test(src('ui/Modal.tsx'))], [true, true, true, true, true, true]);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
