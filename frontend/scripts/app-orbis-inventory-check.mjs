/**
 * ORBIS — NOTHING GOT LOST (documentation/orbis/INVENTORY.md). Without a browser and without the service: what existed in
 * commit 3e0b9c9e5 is frozen in `fixtures/orbis-inventory.json`; this reads the inventory, the code of today and the fixture.
 * New things are allowed; a removed or changed thing fails.
 *
 *   I  every line of the inventory has a proof that exists, and every frozen thing has its line
 *   A  every address opens what it opened: old form, `cogita/<part>` form, bare form; its Polish words are still read
 *   F  every JSON format and template
 *   T  every MCP tool: registered, same name, flags, description beginning, inputs, result fields, order
 *   E  every endpoint of the service is still mapped
 *   P  every page module        K  every collection, entry and document kind
 *   S  every screen exists and is reachable from main.tsx; no module of the five parts fell out of the app
 *
 *   node scripts/app-orbis-inventory-check.mjs
 *   node scripts/app-orbis-inventory-check.mjs --freeze <dir>    writes the fixture anew from an extraction of the base:
 *       git archive 3e0b9c9e5 frontend/src frontend/scripts backend/Api templates | tar -x -C <dir>
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { useLocale } from './i18n-node.mjs';
import { build } from 'esbuild';
await useLocale('en');

const BASE_COMMIT = '3e0b9c9e5';
const FE = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(FE, '..');
const FIXTURE = join(FE, 'scripts/fixtures/orbis-inventory.json');
const INVENTORY = join(REPO, 'documentation/orbis/INVENTORY.md');
const freezeAt = process.argv.indexOf('--freeze');
const ROOT = freezeAt >= 0 ? resolve(process.argv[freezeAt + 1]) : REPO;
const SRC = join(ROOT, 'frontend/src');
const APP = join(SRC, 'app');
const slash = (p) => p.split(sep).join('/');
const read = (file) => readFile(join(ROOT, file), 'utf8');

async function walk(dir, test) {
  const out = [];
  for (const one of await readdir(dir, { withFileTypes: true })) {
    if (['bin', 'obj', 'node_modules'].includes(one.name)) continue;
    const path = join(dir, one.name);
    if (one.isDirectory()) out.push(...await walk(path, test));
    else if (test(one.name)) out.push(path);
  }
  return out;
}

/* ── the addresses of the base: [address, what, routing file, words that file reads] ── */

const VIEW_PARTS = { library: 'bibliotheca', knowledge: 'lexicon', learn: 'lexicon/earlier', scriptorium: 'scriptorium', cantorium: 'cantorium' };
const W = (view) => `#/workspace/${view}`;
const tabs = (prefix, what, file, list) => list.map(([word, says]) => [`${prefix}/${word}`, `${what}: ${says}`, file, [word]]);
const ADDRESSES = () => [
  [W('library'), 'Libraries list', 'library/LibraryView.tsx', []],
  [`${W('library')}/polka`, 'Shelf: one search over all', 'library/LibraryView.tsx', []],
  [`${W('library')}/polka/szukaj/<q>`, 'Shelf search', 'library/shelf/Shelf.tsx', ['szukaj']],
  [`${W('library')}/polka/temat`, 'Shelf by topic', 'library/shelf/Shelf.tsx', ['temat']],
  [`${W('library')}/polka/zdanie`, 'Shelf: check a sentence', 'library/shelf/Shelf.tsx', ['zdanie']],
  [`${W('library')}/polka/gdzie`, 'Shelf: where is what', 'library/shelf/WhereIsWhat.tsx', ['gdzie']],
  ...tabs(`${W('library')}/polka`, 'Shelf entrance', 'library/shelf/shelfModel.ts', [['dzien', 'by day'], ['droga', 'the way'], ['spiewniki', 'songbooks']]),
  [`${W('library')}/polka/dla-kogo`, 'Shelf by audience', 'library/shelf/Shelf.tsx', ['dla-kogo']],
  [`${W('library')}/<L>`, 'One library (default tab zrodla)', 'library/LibraryView.tsx', ['zrodla']],
  ...tabs(`${W('library')}/<L>`, 'Tab', 'library/LibraryView.tsx', [['zrodla', 'works'], ['muzyka', 'music'], ['cytaty', 'quotes'], ['osoby', 'persons'],
    ['mapa', 'library map'], ['json', 'JSON import/export'], ['ustawienia', 'settings'], ['duplikaty', 'duplicates'], ['stare', 'old entries']]),
  [`${W('library')}/<L>/<E>`, 'Entry editor', 'library/LibraryView.tsx', []],
  [`${W('library')}/<L>/<E>/tekst/<loc>`, 'Source reader at a place', 'library/LibraryView.tsx', ['tekst']],
  [`${W('library')}/<L>/<E>/ekran`, 'Big screen of a piece or score', 'library/LibraryView.tsx', ['ekran']],
  [`${W('library')}/<L>/nowy/<kind>`, 'New entry of a kind', 'library/LibraryView.tsx', ['nowy']],
  ...tabs(`${W('library')}/<L>`, 'Liturgia', 'library/liturgy/LiturgyHome.tsx', [['resources', 'resources'], ['songs', 'songs'], ['calendar', 'calendar reader'],
    ['import', 'import'], ['history', 'import history'], ['settings', 'settings']]),
  [`${W('library')}/<L>/resource/<E>`, 'Liturgia: one resource', 'library/liturgy/LiturgyHome.tsx', ['resource']],
  [`${W('library')}/<L>/calendar/<day>`, 'Liturgia: calendar day', 'library/liturgy/LiturgyHome.tsx', ['calendar']],
  [`${W('library')}/<L>/screen/text/<E>`, 'Liturgia: text on the screen', 'library/liturgy/LiturgyHome.tsx', ['screen', 'text']],
  [`${W('library')}/<L>/screen/hour/<day>`, 'Liturgia: an hour on the screen', 'library/liturgy/LiturgyHome.tsx', ['screen', 'hour']],

  [W('knowledge'), 'Knowledge bases list (Wiedza)', 'cogita/parts.ts', []],
  [`${W('knowledge')}/<L>`, 'One base, Wiedza', 'cogita/CogitaHome.tsx', []],
  ...tabs(`${W('knowledge')}/<L>`, 'Base', 'cogita/CogitaHome.tsx', [['wpisy', 'entries'], ['dodaj', 'add'], ['schematy', 'schema'], ['do-zrobienia', 'to do'],
    ['propozycje', 'proposals'], ['wejscia', 'entries from the Library'], ['zaproponuj', 'suggest (readers)'], ['json', 'Cogita JSON'], ['tablice', 'boards'],
    ['stare', 'old entries'], ['ustawienia', 'settings / set up']]),
  [`${W('knowledge')}/<L>/wpisy/<E>`, 'One entry', 'cogita/CogitaHome.tsx', ['wpisy']],
  [`${W('knowledge')}/<L>/dodaj/nowy/<kind>`, 'Add one entry of a kind', 'cogita/parts.ts', ['dodaj', 'nowy']],
  ...tabs(`${W('knowledge')}/<L>/schematy`, 'Schema', 'cogita/parts.ts', [['rodzaje', 'kinds'], ['dodawanie', 'add forms'], ['wyswietlanie', 'views']]),
  ...tabs(`${W('knowledge')}/<L>/tablice`, 'Board', 'cogita/boards/ui/BoardsPage.tsx', [['t', 'one board'], ['z', 'one issue'], ['m', 'one card']]),

  [W('learn'), 'Learning (Nauka): what is due', 'cogita/parts.ts', []],
  [`${W('learn')}/<L>`, 'One base, learning', 'cogita/CogitaHome.tsx', []],
  ...tabs(`${W('learn')}/<L>`, 'Learning', 'cogita/CogitaHome.tsx', [['nauka', 'due now'], ['swiat', 'world map'], ['swiaty', 'group of worlds'], ['lekcje', 'lessons'],
    ['sciezka', 'learning path'], ['grafiki', 'graphics'], ['karty', 'card templates'], ['powtorki', 'revisions'], ['przebiegi', 'flows'], ['klasy', 'classes'],
    ['przeglad', 'explore'], ['zawody', 'contests'], ['odcinki', 'episodes (stories)'], ['arkusze', 'worksheets (laboratories)'], ['zajecia', 'class sessions'],
    ['sesje', 'live sessions'], ['postepy', 'progress'], ['mapa', 'exploration map'], ['nagrody', 'rewards']]),
  [`${W('learn')}/<L>/przebiegi/<E>/graj`, 'Play a flow', 'cogita/FlowPlayer.tsx', []],
  [`${W('learn')}/<L>/sesje/<E>/ekran`, 'Live session on the big screen', 'cogita/CogitaHome.tsx', ['sesje']],
  [`${W('learn')}/<L>/swiat/<E>/wieza/<E>`, 'A tower of a world (lasting address)', 'cogita/parts.ts', ['swiat']],
  [`${W('learn')}/bez-sieci`, 'Learning without network', 'cogita/LearnView.tsx', ['bez-sieci']],
  [`${W('learn')}/bez-sieci/<L>:<E>`, 'Learning without network: one revision', 'cogita/LearnView.tsx', ['bez-sieci']],

  [`${W('knowledge')}/<L>/schemat`, 'Old address: schema', 'cogita/parts.ts', ['schemat']],
  [`${W('learn')}/<L>/schemat/formularz/<E>`, 'Old address: add form', 'cogita/parts.ts', ['schemat', 'formularz']],
  [`${W('learn')}/<L>/wpisy/dodaj/<E>`, 'Old address: add by form', 'cogita/parts.ts', ['wpisy', 'dodaj']],
  [`${W('learn')}/<L>/wpisy/nowy/<kind>`, 'Old address: new entry', 'cogita/parts.ts', ['wpisy', 'nowy']],

  [W('scriptorium'), 'Scriptoria list', 'scriptorium/ScriptoriumView.tsx', []],
  [`${W('scriptorium')}/<L>`, 'One scriptorium (workshop first)', 'scriptorium/ScriptoriumView.tsx', []],
  ...tabs(`${W('scriptorium')}/<L>`, 'Tab', 'scriptorium/ScriptoriumView.tsx', [['projekty', 'works'], ['teksty', 'texts'], ['wyglaszenia', 'deliveries'],
    ['rodzaje', 'text types'], ['reguly', 'rulebook'], ['szablony', 'unit templates'], ['wzory', 'whole-work templates'], ['json', 'JSON'], ['kosz', 'trash'],
    ['ustawienia', 'settings'], ['stare', 'old entries']]),
  [`${W('scriptorium')}/<L>/warsztat`, 'Workshop', 'scriptorium/workshop/Workshop.tsx', []],
  [`${W('scriptorium')}/<L>/warsztat/<ctx>/<E>`, 'Workshop: context desk', 'scriptorium/workshop/Workshop.tsx', []],
  [`${W('scriptorium')}/<L>/kazania`, 'Sermons home', 'scriptorium/sermons/modes.ts', ['kazania']],
  ...tabs(`${W('scriptorium')}/<L>/kazania`, 'Sermons', 'scriptorium/sermons/modes.ts', [['droga', 'road'], ['kalendarz', 'calendar'], ['cykle', 'cycles'],
    ['tematy', 'topics'], ['bloki', 'blocks'], ['szukaj', 'search'], ['zapis', 'capture'], ['pisanie', 'write'], ['opis', 'describe'], ['porzadek', 'organize'],
    ['publikacja', 'publish'], ['sprawdz', 'review queue']]),
  [`${W('scriptorium')}/<L>/kazania/kazanie/<E>/transkrypt/z5%2Ft3`, 'One sermon page: view and point', 'scriptorium/sermons/modes.ts', ['kazanie', 'tafla', 'transkrypt', 'artykul', 'plan']],
  [`${W('scriptorium')}/<L>/kazania/watek/<E>/<q>`, 'One strand of a booklet', 'scriptorium/sermons/modes.ts', ['watek']],
  [`${W('scriptorium')}/<L>/nowy/<kind>`, 'New writing of a kind', 'scriptorium/ScriptoriumView.tsx', ['nowy']],
  [`${W('scriptorium')}/<L>/nowe-dzielo/<preset>`, 'New work, guided', 'scriptorium/ScriptoriumView.tsx', ['nowe-dzielo']],
  [`${W('scriptorium')}/<L>/<E>`, 'Writing editor / work view', 'scriptorium/ScriptoriumView.tsx', []],
  [`${W('scriptorium')}/<L>/<E>/dane`, 'Data tab of a text or songbook', 'scriptorium/ScriptoriumView.tsx', ['dane']],
  ...tabs(`${W('scriptorium')}/<L>/<E>`, 'Songbook', 'scriptorium/songbook/kind.ts', [['ekran', 'screen'], ['piesn', 'song']]),
  ...tabs(`${W('scriptorium')}/<L>/<E>`, 'Work tab', 'scriptorium/work/WorkView.tsx', [['przeglad', 'review'], ['czytanie', 'reading'], ['plan', 'plan'],
    ['przebieg', 'process'], ['pojecia', 'concepts'], ['zrodla', 'sources'], ['kontrola', 'checks'], ['reguly', 'rules'], ['szablony', 'templates'], ['druk', 'print'],
    ['ustawienia', 'settings'], ['struktura', 'structure'], ['tabela', 'table'], ['dane', 'data'], ['poziomy', 'old alias of the review']]),

  [W('cantorium'), 'Studio list (one studio: straight in)', 'cantorium/ui/CantoriumView.tsx', []],
  [`${W('cantorium')}?wszystkie`, 'Studio list even with one studio', 'cantorium/ui/paths.ts', ['wszystkie']],
  [`${W('cantorium')}/nowa?nuty=<L>~<E>~<E>`, 'New session from a Library score', 'cantorium/ui/paths.ts', ['nowa']],
  [`${W('cantorium')}/<L>`, 'Studio home (sessions)', 'cantorium/ui/CantoriumView.tsx', []],
  ...tabs(`${W('cantorium')}/<L>`, 'Studio', 'cantorium/ui/paths.ts', [['urzadzenia', 'devices'], ['cwiczenie', 'practice'], ['licencje', 'licences']]),
  [`${W('cantorium')}/<L>/<E>`, 'Session (records by default)', 'cantorium/ui/paths.ts', []],
  ...tabs(`${W('cantorium')}/<L>/<E>`, 'Session mode', 'cantorium/ui/paths.ts', [['nagrywanie', 'record'], ['rezyserka', 'control room'], ['edycja', 'edit'], ['miks', 'mix']]),

  [`${W('klasa')}/<A>/<L>`, 'Class page (QR), with or without account', 'App.tsx', ['klasa']],
  ['#/zawody', 'Contest join by code', 'App.tsx', ['zawody']],
  ['#/zawody?sesja=<E>&j=a&k=b&e=c', 'Contest join by QR', 'cogita/contest/contestApi.ts', []],
  ['#/razem', 'Together: short code / leader page', 'App.tsx', ['razem']],
  ['#/razem?sesja=<E>&j=a&k=b&e=c&screen=1', 'Together: QR, big screen', 'library/liturgy/show/TogetherPage.tsx', []],
  ['#/piesn/<L>/<E>?glosy=a', 'Song page for readers', 'App.tsx', ['piesn']]
];

const SAMPLE = { L: '11111111-1111-4111-8111-111111111111', E: '22222222-2222-4222-8222-222222222222', A: '33333333-3333-4333-8333-333333333333', q: '%C5%BCaba%20i%2Fsowa', loc: 'XXII%20136', kind: 'work', day: '2026-12-25', preset: 'own%3Aa', ctx: 'kontekst' };
const fill = (address) => address.replace(/<(\w+)>/g, (_, name) => SAMPLE[name] ?? name);

/** The view of an address written with `#/workspace/<view>`, or null. */
const viewOf = (address) => /^#\/workspace\/([a-z]+)(?=$|[/?])/.exec(address)?.[1] ?? null;
/** The address of the new menu for an old one; 'same' where nothing moved. */
export const placeOf = (address) => {
  const view = viewOf(address);
  return view !== null && VIEW_PARTS[view] !== undefined ? address.replace(`#/workspace/${view}`, `#/workspace/cogita/${VIEW_PARTS[view]}`) : 'same';
};

/* ── the screens of the base (component files) ── */

const SCREENS = {
  Bibliotheca: ['library/LibraryView', 'library/shelf/Shelf', 'library/LibraryEditor', 'library/LibraryMap', 'library/OldEntries', 'library/TopicsToIndex', 'library/SourceReader',
    'library/QuoteIntake', 'library/TidyUp', 'library/MusicFiles', 'library/voices/SongPage', 'library/liturgy/LiturgyHome', 'library/liturgy/LiturgyJsonPanel',
    'library/liturgy/show/TogetherPage', 'library/CircleTools', 'library/CircleMove', 'library/CircleUi', 'library/LibraryPublic'],
  Lexicon: ['cogita/CogitaHome', 'cogita/EntityList', 'cogita/EntityEditor', 'cogita/EntityReading', 'cogita/EntitySelection', 'cogita/KnowledgeParts', 'cogita/KindForm',
    'cogita/AddFormEditor', 'cogita/AnchorList', 'cogita/boards/ui/BoardsPage', 'cogita/CogitaJson', 'cogita/CogitaMenu', 'cogita/CogitaSettings'],
  'Earlier worlds': ['cogita/LearnView', 'cogita/LearnPart', 'cogita/LandscapeView', 'cogita/LandscapeHome', 'cogita/worldmap/WorldScreen', 'cogita/worlds/WorldsPage',
    'cogita/LearningPath', 'cogita/FlowEditor', 'cogita/FlowPlayer', 'cogita/GraphicsTab', 'cogita/classes/ClassPage', 'cogita/classes/LearnerHome',
    'cogita/contest/ContestPlay', 'cogita/contest/ContestHost', 'cogita/Progress', 'cogita/ExploreMap', 'cogita/AwayLearn', 'cogita/Sessions'],
  Scriptorium: ['scriptorium/ScriptoriumView', 'scriptorium/WritingEditor', 'scriptorium/TextForm', 'scriptorium/TextArticle', 'scriptorium/work/WorkView',
    'scriptorium/work/ReviewView', 'scriptorium/work/LevelView', 'scriptorium/work/OverviewView', 'scriptorium/work/NewWork', 'scriptorium/work/SourcesView', 'scriptorium/work/ReadView', 'scriptorium/work/CourseView', 'scriptorium/work/WorkTree',
    'scriptorium/work/WorkTable', 'scriptorium/work/WorkConcepts', 'scriptorium/work/RulesPanel', 'scriptorium/work/ChecksPanel', 'scriptorium/work/TemplatesPanel',
    'scriptorium/work/WorkPrint', 'scriptorium/work/WorkSettings', 'scriptorium/songbook/SongbookView', 'scriptorium/TrashView', 'scriptorium/workshop/Workshop',
    'scriptorium/workshop/ContextDesk', 'scriptorium/workshop/FinishBar', 'scriptorium/sermons/CaptureMode', 'scriptorium/sermons/SermonsView',
    'scriptorium/sermons/SermonEditors', 'scriptorium/sermons/DescribeMode', 'scriptorium/sermons/OrganizeMode', 'scriptorium/sermons/PublishMode',
    'scriptorium/sermons/SermonPage', 'scriptorium/sermons/SermonPlayer', 'scriptorium/sermons/RoomCard', 'scriptorium/DeliveryForm', 'scriptorium/TextTypeEditor',
    'scriptorium/TypeFields', 'scriptorium/ArchiveCard', 'scriptorium/UndoImportPanel', 'scriptorium/PlanEditor'],
  Cantorium: ['cantorium/ui/StudioList', 'cantorium/ui/StudioHome', 'cantorium/ui/NewSession', 'cantorium/ui/FromLibrary', 'cantorium/ui/Recovery',
    'cantorium/ui/record/RecordMode', 'cantorium/ui/regie/RegieMode', 'cantorium/ui/edit/EditMode', 'cantorium/ui/mix/MixMode', 'cantorium/ui/session/SessionSettings',
    'cantorium/ui/session/SessionScreen', 'cantorium/ui/devices/DevicesPage', 'cantorium/ui/devices/ReadyList', 'cantorium/ui/practice/PracticePage',
    'cantorium/ui/about/AboutPage', 'cantorium/models/ModelsPanel', 'cantorium/models/ModelsAccount', 'cantorium/models/ModelOffers', 'cantorium/ui/exports/ExportsPanel',
    'cantorium/ui/exports/PublishDialog', 'cantorium/ui/exports/ReportPrint', 'cantorium/ui/exports/SessionFile', 'cantorium/ui/exports/SessionImport',
    'cantorium/links/ScoreRecordings']
};
const PART_DIRS = /^(library|cogita|scriptorium|cantorium|pages\/parts|aiAccess|importCheck)\//;

/* ── reading the code ── */

const exportsOf = (text) => [...text.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:function|const|class)\s+([A-Za-z0-9_]+)/gm)].map((m) => m[1]);
/** Does the file read this word: as a quoted word, a key, or a step of a written address? */
const says = (text, word) => new RegExp(`(['"\`]${word}['"\`/])|(\\b${word}:)|(/${word}['"\`/$])`).test(text);

/** Every file the app is built from, from main.tsx on (relative to src/app). */
async function reachable() {
  const result = await build({
    entryPoints: [join(SRC, 'main.tsx')], bundle: true, write: false, metafile: true, format: 'esm', platform: 'browser', splitting: true, outdir: join(tmpdir(), 'orbis-inv-never'),
    jsx: 'automatic', logLevel: 'silent', nodePaths: [join(FE, 'node_modules')], absWorkingDir: ROOT, define: { 'import.meta.env': '{}' },
    plugins: [{ name: 'vite', setup(b) {
      /* A query import (worker, url, raw): the file is part of the app, what it hands over does not matter here. */
      b.onResolve({ filter: /\?(worker|url|raw|inline)/ }, (a) => a.path.startsWith('.') ? { path: resolve(a.resolveDir, a.path.split('?')[0]), namespace: 'query' } : { path: a.path, external: true });
      b.onLoad({ filter: /.*/, namespace: 'query' }, (a) => ({ contents: /\.[cm]?[jt]sx?$/.test(a.path) ? 'import ' + JSON.stringify(slash(a.path)) + "; export default '';" : "export default '';", resolveDir: dirname(a.path), loader: 'js' }));
      b.onResolve({ filter: /\.(css|svg|png|jpe?g|webp|woff2?|wasm|mp3|ogg)$/ }, (a) => ({ path: a.path, external: true }));
      b.onResolve({ filter: /^virtual:/ }, (a) => ({ path: a.path, external: true }));
    } }]
  });
  return new Set(Object.keys(result.metafile.inputs).map(slash).filter((p) => p.startsWith('frontend/src/app/')).map((p) => p.slice('frontend/src/app/'.length)));
}

/** The app's own code, bundled to be asked. */
async function ask() {
  const dir = await mkdtemp(join(tmpdir(), 'orbis-inv-'));
  const app = `${slash(APP)}/`;
  await writeFile(join(dir, 'entry.ts'), `
export * as routes from '${app}routes';
export * as cogita from '${app}cogita/parts';
export * as cantorium from '${app}cantorium/ui/paths';
export * as sermons from '${app}scriptorium/sermons/modes';
export { BOOK_ROUTES } from '${app}scriptorium/songbook/kind';
export { PARTS } from '${app}pages/parts/registry';
export { KINDS } from '${app}library/libraryKinds';
export * as library from '${app}library/library';
export { DOC_KINDS, QUESTION, ENTITY } from '${app}cogita/kinds';
export { KIND as LITURGY } from '${app}library/liturgy/names';
export * as studio from '${app}cantorium/store/model';
`);
  const out = join(dir, 'bundle.mjs');
  try {
    await build({
      bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', logLevel: 'silent', nodePaths: [join(FE, 'node_modules')],
      banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
      define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
      loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' },
      entryPoints: [join(dir, 'entry.ts')], outfile: out
    });
    globalThis.BroadcastChannel = undefined;
    return await import(pathToFileURL(out).href);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/* What the pure readers of an address say. */
const TRAILS = {
  cogita: ['', 'schemat', 'schemat/x', 'schemat/formularz/x', 'wpisy', 'wpisy/x', 'wpisy/dodaj/x', 'wpisy/nowy/x', 'dodaj/nowy/x', 'schematy/rodzaje', 'schematy/dodawanie', 'schematy/wyswietlanie',
    'tablice/t/x', 'json', 'do-zrobienia', 'propozycje', 'zaproponuj', 'stare', 'ustawienia', 'wejscia', 'nauka', 'swiat/x', 'swiaty/x', 'sciezka', 'powtorki', 'przebiegi/x/graj', 'sesje/x/ekran',
    'zawody', 'postepy', 'mapa', 'karty', 'grafiki', 'nagrody', 'klasy', 'przeglad', 'odcinki', 'arkusze/x/druk', 'zajecia', 'lekcje/x'],
  sermons: ['', 'droga', 'kalendarz/2026-12', 'cykle/x', 'tematy/x', 'bloki/x', 'szukaj/x', 'zapis/x', 'pisanie', 'opis', 'porzadek', 'publikacja/x',
    'kazanie/x', 'kazanie/x/tafla', 'kazanie/x/transkrypt/z5-t3/d', 'kazanie/x/artykul', 'kazanie/x/plan/-/d', 'watek/p/s', 'sprawdz/x']
};
const plain = (value) => JSON.parse(JSON.stringify(value));
const split = (trail) => trail.split('/').filter((one) => one !== '');
const spot = (m, address) => { const at = m.routes.parsePath(fill(address)); return plain({ spot: at.page === null && at.route === 'workspace' ? m.routes.spotOf(at) : null, route: at.route, slug: at.slug, tail: at.tail, page: at.page }); };
const trails = (m) => plain({
  cogita: TRAILS.cogita.map((t) => [t, m.cogita.cogitaTrail(split(t), 'knowledge'), m.cogita.cogitaTrail(split(t), 'learn')]),
  sermons: TRAILS.sermons.map((t) => [t, m.sermons.readSermonTrail(split(t))]),
  cantorium: ['nagrywanie', 'rezyserka', 'edycja', 'miks', 'x'].map((w) => [w, m.cantorium.modeOf(w)]),
  cantoriumWords: [m.cantorium.DEVICES, m.cantorium.PRACTICE, m.cantorium.LICENCES, m.cantorium.NEW_FROM_SCORE, m.cantorium.ALL_STUDIOS],
  bookRoutes: m.BOOK_ROUTES,
  schemaParts: m.cogita.SCHEMA_PARTS
});
const kinds = (m) => plain({
  collection: ['books', 'knowledge', 'writing', 'liturgy', 'notes', 'studio'].map((kind) => [kind, m.library.shownLibraryRow({ kind }), m.library.libraryKindOf({ kind })]),
  notes: [m.library.NOTES_KIND, m.library.NOTE_ROW_KIND, m.library.STUDIO_KIND],
  entry: m.KINDS.map((k) => ({ kind: k.kind, fields: k.fields.map((f) => `${f.key}:${f.type}`) })),
  question: m.QUESTION.fields.map((f) => `${f.key}:${f.type}`),
  doc: [...m.DOC_KINDS, m.ENTITY],
  liturgy: Object.values(m.LITURGY),
  studio: ['SESSION', 'TRACK', 'TAKE', 'MIX', 'VOICE', 'HISTORY', 'REVIEW', 'MODEL'].map((name) => m.studio[name])
});
const modules = (m) => plain(m.PARTS.map((p) => ({ kind: p.kind, retired: p.retired !== undefined, keys: Object.keys(p.json.keys) })));

/* C#: from an opening bracket to its partner, skipping strings and comments. */
function close(text, at) {
  const pairs = { '(': ')', '[': ']' };
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { i = endOfString(text, i); continue; }
    if (c === '/' && text[i + 1] === '/') { i = text.indexOf('\n', i); continue; }
    if (c === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i) + 1; continue; }
    if (pairs[c] !== undefined) depth++;
    else if (c === ')' || c === ']') { depth--; if (depth === 0) return i; }
  }
  throw new Error('unbalanced');
}
function endOfString(text, at) {
  if (text.startsWith('"""', at)) return text.indexOf('"""', at + 3) + 2;
  const verbatim = text[at - 1] === '@' || (text[at - 1] === '$' && text[at - 2] === '@');
  for (let i = at + 1; i < text.length; i++) {
    if (!verbatim && text[i] === '\\') { i++; continue; }
    if (text[i] === '"') { if (verbatim && text[i + 1] === '"') { i++; continue; } return i; }
  }
  throw new Error('open string');
}
/** The text of the string literals in a piece of C# (a description put together with +). */
function literals(piece) {
  let out = '';
  for (let i = 0; i < piece.length; i++) {
    if (piece[i] !== '"') continue;
    const end = endOfString(piece, i);
    out += piece.startsWith('"""', i) ? piece.slice(i + 3, end - 2) : piece.slice(i + 1, end).replace(/\\(.)/g, '$1');
    i = end;
  }
  return out;
}
/** Split at the commas of the top level. */
function commas(text) {
  const out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') { i = endOfString(text, i); continue; }
    if ('([<{'.includes(text[i])) depth++;
    else if (')]>}'.includes(text[i])) depth--;
    else if (text[i] === ',' && depth === 0) { out.push(text.slice(from, i)); from = i + 1; }
  }
  out.push(text.slice(from));
  return out.map((s) => s.trim()).filter((s) => s !== '');
}
const INJECTED = /^(IHttpContextAccessor|Db|IConfiguration|CancellationToken|IServiceProvider|IHttpClientFactory|ILogger\b|ILoggerFactory|IMemoryCache|IWebHostEnvironment|TimeProvider)/;

async function cs() {
  const files = (await walk(join(ROOT, 'backend/Api'), (n) => n.endsWith('.cs'))).map((f) => slash(relative(ROOT, f))).sort();
  const texts = new Map();
  for (const file of files) texts.set(file, await read(file));
  const tools = [], records = {}, endpoints = [];
  for (const [file, text] of texts) {
    for (const m of text.matchAll(/\.Map(Get|Post|Put|Delete|Patch|Methods|Mcp)\(\s*"([^"]+)"/g)) endpoints.push(`${m[1].toUpperCase()} ${m[2]}`);
    for (const m of text.matchAll(/\[McpServerTool\(/g)) {
      const attribute = text.slice(m.index, close(text, m.index) + 1);
      let at = m.index + attribute.length, description = '';
      for (;;) {
        at += /^(\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*/.exec(text.slice(at))[0].length;
        if (text[at] !== '[') break;
        const end = close(text, at);
        const block = text.slice(at, end + 1);
        if (block.startsWith('[Description(')) description = literals(block);
        at = end + 1;
      }
      const open = text.indexOf('(', at + /^\s*public static (async )?(Task<\([^)]*\)>|[\w<>?[\], ]+?)\s+\w+/.exec(text.slice(at))[0].length - 1);
      const head = /public static (?:async )?(.+?)\s+(\w+)\s*$/.exec(text.slice(at, open).trim());
      const inputs = commas(text.slice(open + 1, close(text, open))).map((param) => {
        let rest = param, says_ = '';
        while (rest.startsWith('[')) { const end = close(rest, 0); if (rest.startsWith('[Description(')) says_ = literals(rest.slice(0, end + 1)); rest = rest.slice(end + 1).trim(); }
        const [declared, ...fallback] = rest.split('=');
        const words = declared.trim().split(/\s+/);
        return { name: words.at(-1), type: words.slice(0, -1).join(' '), default: fallback.length > 0 ? fallback.join('=').trim() : null, description: says_ };
      }).filter((p) => !INJECTED.test(p.type));
      const owner = [...text.slice(0, m.index).matchAll(/^(?:public|internal|file)[\w ]*?\bclass\s+(\w+)/gm)].at(-1)?.[1] ?? '';
      tools.push({ file, owner, method: head[2], name: /Name = "([^"]+)"/.exec(attribute)?.[1] ?? new RegExp('const string ' + (/Name = [\w.]*?(\w+),/.exec(attribute)?.[1] ?? '?') + ' = "([^"]+)"').exec([...texts.values()].join(''))?.[1] ?? attribute, attribute: attribute.replace(/\s+/g, ' ').replace(/Name = "list_import_formats",Title/, 'Name = "list_import_formats", Title'), result: head[1], description, inputs });
    }
    if (/\/AiMcp[\w.]*\.cs$/.test(file)) {
      for (const m of text.matchAll(/\brecord\s+(\w+)\s*\(/g)) {
        const open = m.index + m[0].length - 1;
        records[m[1]] = commas(text.slice(open + 1, close(text, open)).replace(/\/\/\/?[^\n]*\n|\/\*[\s\S]*?\*\//g, '')).map((f) => f.replace(/\[[^\]]*\]\s*/g, '').split('=')[0].replace(/\s+/g, ' ').trim());
      }
    }
  }
  return { tools, records, endpoints: [...new Set(endpoints)].sort(), main: texts.get('backend/Api/Library/AiMcp.cs') };
}

/** Every `recreatio/…` or `recreatio.…` format word written in the app. */
async function formatWords(files) {
  const out = {};
  for (const file of files) {
    if (!/\.tsx?$/.test(file)) continue;
    for (const m of (await readFile(join(APP, file), 'utf8')).matchAll(/(?<=['"`\\])recreatio(\/[a-z0-9-]+|\.(?:cogita|cantorium)\.[a-z]+)(?=['"`\\])/g)) (out[m[0]] ??= []).push(file);
  }
  return out;
}
const importFormats = async () => JSON.parse(await read('backend/Api/Library/ImportFormats.json')).formats.map(({ id, title, group }) => ({ id, title, group }));

/* ── freeze ── */

if (freezeAt >= 0) {
  const m = await ask();
  const files = await reachable();
  const code = await cs();
  const addresses = [];
  for (const [address, what, file, words] of ADDRESSES()) {
    const text = await readFile(join(APP, file), 'utf8');
    for (const word of words) assert.ok(says(text, word), `base: ${file} does not say ${word} (${address})`);
    addresses.push({ address, what, file, words, expect: spot(m, address), bare: viewOf(address) === null ? null : spot(m, address.replace('#/workspace/', '#/')) });
  }
  const screens = [];
  for (const [part, list] of Object.entries(SCREENS)) {
    for (const one of list) {
      const file = `${one}.tsx`;
      if (!files.has(file)) { console.log(`not frozen, ${existsSync(join(APP, file)) ? 'not reachable in the base' : 'not in the base'}: ${file}`); continue; }
      screens.push({ part, file, exports: exportsOf(await readFile(join(APP, file), 'utf8')) });
    }
  }
  const templates = (await walk(join(ROOT, 'templates'), () => true)).map((f) => slash(relative(ROOT, f))).sort();
  const checks = (await readdir(join(ROOT, 'frontend/scripts'))).filter((n) => /^app-.*-check\.mjs$/.test(n)).sort();
  const fixture = {
    base: BASE_COMMIT, addresses, trails: trails(m), formats: await importFormats(), formatWords: Object.keys(await formatWords(files)).sort(), templates,
    tools: code.tools, records: code.records, endpoints: code.endpoints, modules: modules(m), kinds: kinds(m), screens,
    partFiles: [...files].filter((f) => PART_DIRS.test(f)).sort(), checks
  };
  await writeFile(FIXTURE, `${JSON.stringify(fixture, null, 1)}\n`);
  console.log(`frozen: ${addresses.length} addresses, ${fixture.formats.length} formats, ${fixture.tools.length} tools, ${fixture.endpoints.length} endpoints, ${fixture.modules.length} modules, ${fixture.kinds.entry.length} entry kinds, ${screens.length} screens`);
  process.exit(0);
}

/* ── check ── */

const fx = JSON.parse(await readFile(FIXTURE, 'utf8'));
let failed = 0;
const ok = async (name, run) => {
  try {
    const wrong = [];
    const note = await run(wrong);
    if (wrong.length > 0) throw new Error(wrong.join('\n     '));
    console.log(`ok   ${name}${typeof note === 'string' && note !== '' ? `\n     note: ${note}` : ''}`);
  } catch (error) { failed += 1; console.error(`FAIL ${name}\n     ${error.message}`); }
};

/* The inventory: `## Section` headings, then tables; the first cell holds the key in backticks, the last the proof. */
const rows = {};
{
  let section = '';
  for (const line of (await readFile(INVENTORY, 'utf8')).split(/\r?\n/)) {
    if (line.startsWith('## ')) section = line.slice(3).split(/[ (—]/)[0];
    if (!line.startsWith('| `')) continue;
    const cells = line.slice(1, -1).split(' | ').map((c) => c.trim());
    (rows[section] ??= []).push({ key: cells[0].replace(/^`|`$/g, ''), cells, proof: cells.at(-1) });
  }
}
const keysOf = (section) => new Set((rows[section] ?? []).map((r) => r.key));
const covers = (wrong, section, keys) => {
  const have = keysOf(section);
  for (const key of keys) if (!have.has(key)) wrong.push(`no line for ${key} in ${section}`);
  for (const key of have) if (!keys.includes(key)) wrong.push(`line without a frozen thing in ${section}: ${key}`);
};

await ok(`I the inventory has a line for every frozen thing (${Object.entries(rows).map(([s, r]) => `${s} ${r.length}`).join(', ')})`, (wrong) => {
  covers(wrong, 'Addresses', fx.addresses.map((a) => a.address));
  covers(wrong, 'Formats', [...fx.formats.map((f) => f.id), ...fx.formatWords]);
  covers(wrong, 'MCP', fx.tools.map((t) => t.name));
  covers(wrong, 'Endpoints', fx.endpoints.filter((e) => keysOf('Endpoints').has(e) || /\/(library|libraries|ai|ai-access|ai-connections|mcp|oauth|learn|cogita|seat\/\{token\}\/(library|learn|cogita)|publish|telemetry)\b|ai-access|\.well-known/.test(e)));
  covers(wrong, 'Page', fx.modules.map((p) => p.kind));
  covers(wrong, 'Kinds', [...fx.kinds.collection.map(([k]) => `collection:${k}`), ...fx.kinds.entry.map((k) => `entry:${k.kind}`),
    ...fx.kinds.doc.map((k) => `doc:${k}`), ...fx.kinds.liturgy.map((k) => `liturgy:${k}`), ...fx.kinds.studio.map((k) => `studio:${k}`)]);
  covers(wrong, 'Screens', fx.screens.map((s) => s.file));
});

await ok('I every line names a proof that exists; its place agrees', (wrong) => {
  for (const [section, list] of Object.entries(rows)) {
    for (const row of list) {
      if (row.proof !== 'inventory check' && !existsSync(join(FE, 'scripts', row.proof)) && !existsSync(join(REPO, 'backend/Api.Tests', row.proof))) wrong.push(`${section} ${row.key}: no such proof ${row.proof}`);
      if (section === 'Addresses') {
        const place = row.cells[3].replace(/`/g, '');
        if (place !== placeOf(row.key)) wrong.push(`${row.key}: the line says ${place}, the parser ${placeOf(row.key)}`);
      }
    }
  }
});

const m = await ask();
await ok(`A ${fx.addresses.length} addresses lead where they led: old, cogita and bare form`, (wrong) => {
  for (const one of fx.addresses) {
    const now = spot(m, one.address);
    if (JSON.stringify(now) !== JSON.stringify(one.expect)) wrong.push(`${one.address}: ${JSON.stringify(now)} instead of ${JSON.stringify(one.expect)}`);
    const place = placeOf(one.address);
    if (place !== 'same') {
      const added = spot(m, place);
      if (JSON.stringify(added.spot) !== JSON.stringify(one.expect.spot)) wrong.push(`${place}: ${JSON.stringify(added.spot)} instead of ${JSON.stringify(one.expect.spot)}`);
    }
    if (one.bare !== null && JSON.stringify(spot(m, one.address.replace('#/workspace/', '#/'))) !== JSON.stringify(one.bare)) wrong.push(`bare ${one.address}`);
  }
});
await ok('A the words of each address are still read by the file that reads them', async (wrong) => {
  for (const one of fx.addresses) {
    if (!existsSync(join(APP, one.file))) { wrong.push(`${one.file} is gone (${one.address})`); continue; }
    const text = await readFile(join(APP, one.file), 'utf8');
    for (const word of one.words) if (!says(text, word)) wrong.push(`${one.file} no longer says '${word}' (${one.address})`);
  }
});
await ok('A the readers of tab words answer as before (base, sermons, studio, songbook)', () => { assert.deepEqual(trails(m), fx.trails); });
await ok('A learn words and knowledge words keep their part; `lexicon/earlier` goes back to `learn`', (wrong) => {
  for (const [trail, knowledge] of fx.trails.cogita) {
    const [first] = split(trail);
    if (first !== undefined && first !== 'ustawienia' && m.cogita.partOfTab(split(knowledge.tail.join('/'))[0]) !== knowledge.part) wrong.push(trail);
  }
  for (const one of fx.addresses.filter((a) => viewOf(a.address) === 'learn')) {
    if (m.routes.canonicalHash(fill(placeOf(one.address))) !== fill(one.address)) wrong.push(`canonical ${one.address}`);
  }
});

const files = await reachable();
await ok(`F ${fx.formats.length} import formats: same ids and groups, same order`, (wrong) => {
  return (async () => {
    const now = await importFormats();
    const byId = new Map(now.map((f) => [f.id, f]));
    const renamed = [];
    for (const old of fx.formats) {
      const here = byId.get(old.id);
      if (here === undefined) { wrong.push(`${old.id} is gone`); continue; }
      if (here.group !== old.group) wrong.push(`${old.id}: group ${old.group} → ${here.group}`);
      if (here.title !== old.title) {
        if (here.title === old.title.replace('Skryptorium', 'Scriptorium').replace('Biblioteka', 'Bibliotheca')) renamed.push(old.id);
        else wrong.push(`${old.id}: title ${old.title} → ${here.title}`);
      }
    }
    const order = now.map((f) => f.id).filter((id) => fx.formats.some((f) => f.id === id));
    if (JSON.stringify(order) !== JSON.stringify(fx.formats.map((f) => f.id).filter((id) => byId.has(id)))) wrong.push('the order of list_import_formats changed');
    return renamed.length > 0 ? `title renamed with its part: ${renamed.join(', ')}` : '';
  })();
});
await ok(`F ${fx.formatWords.length} format words are still in the built app`, async (wrong) => {
  const now = await formatWords(files);
  for (const word of fx.formatWords) if (now[word] === undefined) wrong.push(`${word} is gone`);
});
await ok(`F ${fx.templates.length} templates are still there`, (wrong) => { for (const file of fx.templates) if (!existsSync(join(REPO, file))) wrong.push(`${file} is gone`); });

const code = await cs();
await ok(`T ${fx.tools.length} tools are registered in their order`, (wrong) => {
  assert.match(code.main, /\.WithTools<AiMcpTools>\(AiMcpTools\.Json\)/);
  const names = fx.tools.map((t) => t.name);
  const now = code.tools.filter((t) => t.owner === 'AiMcpTools').map((t) => t.name);
  for (const name of names) if (!now.includes(name)) wrong.push(`${name} is not a tool of AiMcpTools`);
  assert.deepEqual(now.filter((n) => names.includes(n)), names.filter((n) => now.includes(n)), 'order changed');
  const every = code.tools.map((t) => t.name);
  for (const name of new Set(every.filter((n, i) => every.indexOf(n) !== i))) wrong.push(`${name} is declared twice`);
  const added = now.filter((n) => !names.includes(n));
  return added.length > 0 ? `new in AiMcpTools (changes the listed set): ${added.join(', ')}` : '';
});
await ok('T names, titles, flags, description beginnings', (wrong) => {
  const longer = [];
  for (const old of fx.tools) {
    const here = code.tools.find((t) => t.name === old.name);
    if (here === undefined) { wrong.push(`${old.name} is gone`); continue; }
    /* 2026-12-29: "obszar" became "grupa" in the title people read. */
    if (here.attribute !== old.attribute.replace('Udostępnione obszary', 'Udostępnione grupy')) wrong.push(`${old.name}: ${old.attribute} → ${here.attribute}`);
    if (here.description.slice(0, 120) !== old.description.slice(0, 120)) wrong.push(`${old.name}: description begins differently`);
    else if (here.description !== old.description) longer.push(old.name);
  }
  return longer.length > 0 ? `description changed after its first 120 characters: ${longer.join(', ')}` : '';
});
await ok('T input schema: parameters, types, defaults, order', (wrong) => {
  const reworded = [];
  for (const old of fx.tools) {
    const here = code.tools.find((t) => t.name === old.name);
    if (here === undefined) continue;
    const shape = (list) => list.map(({ name, type, default: d }) => `${type} ${name}${d === null ? '' : ` = ${d}`}`);
    const before = shape(old.inputs), after = shape(here.inputs);
    const added = here.inputs.filter((p) => !old.inputs.some((o) => o.name === p.name));
    if (JSON.stringify(after.filter((_, i) => !added.includes(here.inputs[i]))) !== JSON.stringify(before)) wrong.push(`${old.name}: (${before.join(', ')}) → (${after.join(', ')})`);
    for (const p of added) if (p.default === null) wrong.push(`${old.name}: new required parameter ${p.name}`);
    else reworded.push(`${old.name}: new optional ${p.name}`);
    for (const o of old.inputs) {
      const p = here.inputs.find((x) => x.name === o.name);
      if (p === undefined) continue;
      if (p.description.slice(0, 40) !== o.description.slice(0, 40)) wrong.push(`${old.name}.${o.name}: parameter description begins differently`);
      else if (p.description !== o.description) reworded.push(`${old.name}.${o.name}: description extended`);
    }
  }
  return reworded.join('; ');
});
await ok('T result types keep their fields', (wrong) => {
  for (const [name, fields] of Object.entries(fx.records)) {
    const now = code.records[name];
    if (now === undefined) { wrong.push(`record ${name} is gone from AiMcp*.cs`); continue; }
    const kept = now.filter((f) => fields.includes(f));
    if (JSON.stringify(kept) !== JSON.stringify(fields)) wrong.push(`${name}: (${fields.join(', ')}) → (${now.join(', ')})`);
  }
});

await ok(`E ${fx.endpoints.length} endpoints (all of the service) are still mapped`, (wrong) => {
  for (const one of fx.endpoints) if (!code.endpoints.includes(one)) wrong.push(`${one} is gone`);
});

await ok(`P ${fx.modules.length} page modules: same kinds, order, JSON keys; none newly retired`, (wrong) => {
  const now = modules(m);
  for (const old of fx.modules) {
    const here = now.find((p) => p.kind === old.kind);
    if (here === undefined) { wrong.push(`${old.kind} is gone`); continue; }
    if (here.retired && !old.retired) wrong.push(`${old.kind} is retired now`);
    for (const key of old.keys) if (!here.keys.includes(key)) wrong.push(`${old.kind}: JSON key ${key} is gone`);
  }
  assert.deepEqual(now.map((p) => p.kind).filter((k) => fx.modules.some((o) => o.kind === k)), fx.modules.map((p) => p.kind).filter((k) => now.some((o) => o.kind === k)), 'order changed');
});

await ok('K collection kinds are shown and read as before', () => { const now = kinds(m); assert.deepEqual(now.collection, fx.kinds.collection); assert.deepEqual(now.notes, fx.kinds.notes); });
await ok(`K ${fx.kinds.entry.length} entry kinds with their fields; question fields; ${fx.kinds.doc.length} document kinds; liturgy; studio`, (wrong) => {
  const now = kinds(m);
  for (const old of fx.kinds.entry) {
    const here = now.entry.find((k) => k.kind === old.kind);
    if (here === undefined) { wrong.push(`entry kind ${old.kind} is gone`); continue; }
    for (const field of old.fields) if (!here.fields.includes(field)) wrong.push(`${old.kind}: field ${field} is gone or changed`);
  }
  for (const list of ['question', 'doc', 'liturgy', 'studio']) for (const one of fx.kinds[list]) if (!now[list].includes(one)) wrong.push(`${list}: ${one} is gone or changed`);
});

await ok(`S ${fx.screens.length} screens exist, export what they did and are reachable from main.tsx`, async (wrong) => {
  for (const screen of fx.screens) {
    if (!existsSync(join(APP, screen.file))) { wrong.push(`${screen.file} is gone`); continue; }
    if (!files.has(screen.file)) wrong.push(`${screen.file} is not reachable from main.tsx`);
    const here = exportsOf(await readFile(join(APP, screen.file), 'utf8'));
    for (const name of screen.exports) if (!here.includes(name)) wrong.push(`${screen.file} no longer exports ${name}`);
  }
});
await ok(`S ${fx.partFiles.length} modules of the five parts are still part of the app`, (wrong) => {
  for (const file of fx.partFiles) if (!files.has(file)) wrong.push(`${file} ${existsSync(join(APP, file)) ? 'is not imported any more' : 'is gone'}`);
});
await ok(`S ${fx.checks.length} check scripts of the base are still there`, (wrong) => { for (const name of fx.checks) if (!existsSync(join(FE, 'scripts', name))) wrong.push(`${name} is gone`); });

if (failed > 0) { console.error(`${failed} failed`); process.exit(1); }
console.log('All checks of the inventory passed.');
