/**
 * 2026-12-23 — THE HOME OF THE SERMONS (scriptorium/sermons/home/, review/), without a browser and without a service, on the
 * example cases in templates/sermons/ (made-up texts; the 7 June board data is the owner's own) and made-up places of service:
 *
 *   Folder        files named by date and time (2026-06-07_1109_Tr1.mp3 and 070626_110947_Tr1) go to the delivery of that time;
 *                 no match, two candidates, a recording already there is replaced only when asked, the .vtt goes with it
 *   Tree          retreat → day → audience → sermon, the extra sermon in its place, a free place free; the grid across and along
 *   Counts        sermons · deliveries · series · without recording · to check · public · other texts — each its list
 *   Status        one mark: to check / checked / public
 *   Calendar      a sermon once per day, its deliveries under it by time
 *   Droga         a 2019 text without a place belongs to the station of its date (derived)
 *   Search        a transcript hit names the delivery, the second and the point spoken there
 *   Review        the queue structure by structure, sermon by sermon; checking a field or a whole sermon
 *   Not a book    sermon structures hide the book workflow (work tabs, list of works)
 *   Drawing       every entry of the home, the structure page and the review queue draw without missing words
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-sermon-home-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const S = `${app}scriptorium/sermons/`;
await writeFile(entry, `
export * as FM from '${S}home/folderMatch';
export * as HM from '${S}home/homeModel';
export * as RM from '${S}review/reviewModel';
export * as SM from '${S}sermonModel';
export * as PR from '${S}proposals';
export * as LO from '${S}litDayOf';
export * as ST from '${S}stations';
export { SermonHome } from '${S}home/SermonHome';
export { ReviewQueue } from '${S}review/ReviewQueue';
export { hitHref } from '${S}home/HomeSearch';
export { WorkTabs } from '${app}scriptorium/work/WorkView';
export { WorksList } from '${app}scriptorium/ScriptoriumView';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
export { entryTitle } from '${app}library/libraryKinds';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { FM, HM, RM, SM, PR, LO } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

function storeOf(libraryId) {
  const list = [];
  const s = {
    libraryId, revision: 1, loaded: true, areaId: 'area', list,
    all: () => list, own: (id) => list.find((e) => e.id === id), ownByKey: (k) => list.find((e) => e.key === k), readable: () => list,
    get: (id) => list.find((e) => e.id === id), byKey: (k) => { const key = k.replace(/^@/, ''); return list.find((e) => e.key === key); },
    ofKind: (k) => list.filter((e) => e.kind === k), backlinks: (id) => list.filter((e) => JSON.stringify(e.data).includes(id) && e.id !== id), title: (e) => X.entryTitle(e, s),
    subscribe: () => () => undefined, openFile: async () => null, texts: () => [],
    put: (inputs) => {
      for (const x of inputs) {
        const was = list.find((e) => e.id === x.id);
        const data = Object.fromEntries(Object.entries(x.data).filter(([, v]) => v !== undefined && v !== ''));
        if (was === undefined) list.push({ id: x.id ?? `n-${list.length}`, kind: x.kind, ...(x.key === undefined ? {} : { key: x.key }), data, libraryId, updatedAt: '2026-12-01T10:00:00Z' });
        else list[list.indexOf(was)] = { ...was, data };
      }
      s.revision += 1;
      return s;
    }
  };
  return s;
}
const fixture = async (name) => JSON.parse(await readFile(join(process.cwd(), '..', 'templates', 'sermons', `${name}.json`), 'utf8'));
const imported = (store, doc) => { const plan = X.planScriptoriumImport(doc, store); assert.ok(!('error' in plan), plan.error); store.put(plan.drafts); };
const checkAll = (store) => store.put(store.list.filter((e) => PR.uncheckedCount(e.kind, e.data) > 0).map((e) => ({ id: e.id, kind: e.kind, data: { ...e.data, ...PR.checkedPatch(e.kind, e.data) } })));
const dayOf = (date) => LO.litDayOf(date);
const html = (element) => X.renderToStaticMarkup(element);
const words = (markup) => markup.replace(/data-[a-z-]+="[^"]*"/g, '').replace(/href="[^"]*"/g, '');

try {
  /* == The folder ================================================================================================ */
  eq(FM.stampOf('2026-06-07_1109_Tr1.mp3'), { date: '2026-06-07', minute: 669, track: 'Tr1' }, 'folder: the script\'s name: date, time, track');
  eq(FM.stampOf('070626_110947_Tr1.mp3'), { date: '2026-06-07', minute: 669, track: 'Tr1' }, 'folder: the recorder\'s name ddmmyy_hhmmss gives the same');
  eq(FM.stampOf('20260607_123512.mp3'), { date: '2026-06-07', minute: 755, track: '' }, 'folder: yyyymmdd_hhmmss');
  eq(FM.stampOf('kazanie.mp3'), null, 'folder: no date, no stamp');
  eq([FM.timeInWords('Msza 11.00'), FM.timeInWords('Msza o 10:30'), FM.timeInWords('Roraty')], [660, 630, null], 'folder: the time of a Mass in its occasion');

  const del = (id, data) => ({ id, kind: 'delivery', data: { date: '2026-06-07', ...data } });
  const d11 = del('d11', { occasion: 'Msza 11.00' });
  const d1230 = del('d1230', { occasion: 'Msza 12.30', recordings: [{ id: 'n1', label: 'stare_Tr1', file: { file: 'f0', type: 'audio/mpeg', name: 'stare_Tr1.mp3' } }] });
  const d18 = del('d18', { date: '2026-06-08', occasion: 'Msza 18.00' });
  const f = (name) => ({ name });
  const m = FM.matchFolder([f('2026-06-07_1109_Tr1.mp3'), f('2026-06-07_1109_Tr1.vtt'), f('070626_123512_Tr1.mp3'), f('2026-06-09_1000_Tr1.mp3'), f('notatki.txt')], [d11, d1230, d18]);
  eq(m.files.map((x) => [x.file.name, x.delivery, x.how, x.vtt?.name ?? null, x.replaces]), [
    ['070626_123512_Tr1.mp3', 'd1230', 'time', null, true],
    ['2026-06-07_1109_Tr1.mp3', 'd11', 'time', '2026-06-07_1109_Tr1.vtt', false],
    ['2026-06-09_1000_Tr1.mp3', null, 'none', null, false]
  ], 'folder: 11:09 goes to the Mass of 11.00 (with its VTT), 12:35 to the Mass of 12.30 (which has a recording: replaced only when asked), 9 June to nothing');
  eq([m.without, m.ignored.map((x) => x.name)], [[], ['notatki.txt']], 'folder: no delivery of those days is without a file; other files are left out');
  const lonely = FM.matchFolder([f('2026-06-08_1000_Tr1.mp3')], [d11, d18]);
  eq([lonely.files[0].delivery, lonely.files[0].how, lonely.without], [null, 'none', ['d18']], 'folder: 10:00 does not fit the Mass at 18.00; that delivery is flagged as without a file');
  const twin = FM.matchFolder([f('2026-06-07_1109_Tr1.mp3')], [d11, del('d11b', { occasion: 'Msza 11.00 (kaplica)' })]);
  eq([twin.files[0].delivery, twin.files[0].how, twin.files[0].candidates], [null, 'choose', ['d11', 'd11b']], 'folder: two Masses at the same time — two candidates, the author chooses');
  eq(FM.chooseDelivery(twin.files[0], 'd11b', [d11, del('d11b', {})]).delivery, 'd11b', 'folder: the author\'s choice');
  const near = FM.matchFolder([f('2026-06-07_1120_Tr1.mp3')], [d11, del('d1130', { occasion: 'Msza 11.30' })]);
  eq([near.files[0].delivery, near.files[0].candidates], ['d11', ['d11', 'd1130']], 'folder: of two Masses that fit, the one that began before the file wins');
  const exact = FM.matchFolder([f('2026-06-07_1109_Tr2.mp3')], [del('dx', { occasion: 'Msza', recordings: [{ id: 'n1', label: '070626_110947_Tr1', file: { file: 'f1' } }] }), d1230]);
  eq([exact.files[0].delivery, exact.files[0].replaces], ['dx', false], 'folder: a delivery whose recording carries the recorder\'s name is matched by that time; Tr2 does not replace its Tr1');
  /* Two tracks of one Mass: Tr1 replaces the old Tr1, Tr2 comes beside it — applied one after the other, nothing pushed out. */
  const tracks = del('dt', { occasion: 'Msza 11.00', recordings: [{ id: 'n1', label: '070626_110947_Tr1', file: { file: 'old1', name: '070626_110947_Tr1.mp3' }, vtt: { file: 'old1v' } }] });
  const both = FM.matchFolder([f('2026-06-07_1109_Tr1.mp3'), f('2026-06-07_1109_Tr2.mp3')], [tracks]);
  eq(both.files.map((x) => [x.file.name, x.delivery, x.replaces]), [['2026-06-07_1109_Tr1.mp3', 'dt', true], ['2026-06-07_1109_Tr2.mp3', 'dt', false]], 'folder: Tr1 and Tr2 of one Mass — only Tr1 replaces (the old Tr1)');
  let applied = tracks.data;
  const gone = [];
  for (const [name, file] of [['2026-06-07_1109_Tr1.mp3', 'new1'], ['2026-06-07_1109_Tr2.mp3', 'new2']]) {
    const old = FM.replacedIn(applied, name);
    if (old !== null) gone.push(...FM.ownFiles(old, 'MINE'));
    applied = { ...applied, recordings: FM.recordingsWith(applied, { name, file: { file } }, true) };
  }
  eq([applied.recordings.map((r) => [r.id, r.label, r.file.file]), gone], [[['n1', '2026-06-07_1109_Tr1', 'new1'], ['n2', '2026-06-07_1109_Tr2', 'new2']], ['old1', 'old1v']], 'folder: in sequence — the new Tr1 in place of the old (its id kept), Tr2 beside it; the old sound and VTT to remove after the save');
  eq([FM.replacedIn(tracks.data, '2026-06-07_1109.mp3'), FM.ownFiles({ file: { file: 'x', library: 'OTHER' } }, 'MINE')], [null, []], 'folder: a file without a track replaces nothing; another library\'s file is never removed');
  /* A timed and an untimed delivery on one day: an evening file goes to the untimed one. */
  const morning = del('d9', { occasion: 'Msza 9.00' }), evening = del('dw', { occasion: 'Msza wieczorna' });
  const late = FM.matchFolder([f('2026-06-07_1805_Tr1.mp3')], [morning, evening]);
  eq([late.files[0].delivery, late.files[0].how, late.without], ['dw', 'date', ['d9']], 'folder: no timed Mass fits 18:05 — the one untimed delivery of the day takes it');
  const late2 = FM.matchFolder([f('2026-06-07_1805_Tr1.mp3')], [morning, evening, del('dk', { occasion: 'Nabożeństwo' })]);
  eq([late2.files[0].delivery, late2.files[0].how, late2.files[0].candidates], [null, 'choose', ['dw', 'dk']], 'folder: two untimed deliveries — the author chooses');
  const byDate = FM.matchFolder([f('2026-06-08_0930.mp3')], [del('only', { date: '2026-06-08' })]);
  eq([byDate.files[0].delivery, byDate.files[0].how], ['only', 'date'], 'folder: no time known — the one delivery of that date');
  eq(FM.recordingsWith(d1230.data, { name: '070626_123512_Tr1.mp3', file: { file: 'f9' } }, true).map((r) => [r.id, r.label, r.file.file]), [['n1', '070626_123512_Tr1', 'f9']], 'folder: replace — the old recording gives way, its id stays');
  eq(FM.recordingsWith(d1230.data, { name: '070626_123512_Tr1.mp3', file: { file: 'f9' }, vtt: { file: 'v9' } }, false).map((r) => [r.id, r.file.file, r.vtt?.file ?? null]), [['n1', 'f0', null], ['n2', 'f9', 'v9']], 'folder: not replaced — beside it, with its VTT');

  /* == The cases ================================================================================================= */
  const mine = storeOf('MINE');
  for (const name of ['rekolekcje', 'roraty', 'niedziela', 'pogrzeb', 'tafla-2026-06-07']) imported(mine, await fixture(name));
  /* A day of the retreat with a free place, a 2019 manuscript without a place, an article, a building block. */
  const retreat = mine.list.find((e) => e.key === 'rekolekcje-2026');
  mine.put([
    { id: 'free-day', kind: 'node', data: { project: retreat.id, order: 5, title: 'Wolny dzień' } },
    { id: 'manu-2019', kind: 'text', data: { title: 'Rękopis bez miejsca', date: '2019-05-12', kinds: ['sunday'], body: 'Dawny tekst.' } },
    { id: 'art-2025', kind: 'text', data: { title: 'W stronę Koinonii', date: '2025-10-05', kinds: ['article'], topics: ['wspólnota'] } },
    { id: 'blk', kind: 'text', data: { title: 'Historia o mango', use: 'block', plan: [{ id: 't1', text: 'Mango' }] } },
    { id: 'st1', kind: 'station', data: { place: 'Kraków-Mistrzowice', parish: 'św. Maksymiliana', from: '2018-08-25', to: '2021-06-30', role: 'vicar' } },
    { id: 'st2', kind: 'station', data: { place: 'Kraków-Prądnik Czerwony', parish: 'św. Jana Chrzciciela', from: '2025-08-25', to: '2026-06-30', role: 'vicar' } }
  ]);
  const raw = SM.sermonsIn(mine, dayOf);
  ok(raw.every((s) => HM.statusOf(s, null) === 'check' || PR.uncheckedCount('text', s.text.data) === 0), 'status: what an import brought is to check');
  const structures = SM.structuresOf(mine);
  const looseItems = () => HM.archiveItems(SM.sermonsIn(mine, dayOf), mine.list.filter((e) => e.kind === 'text' && e.data.use !== 'block'), mine);
  const before = HM.homeCounts(looseItems(), structures, null, 1);
  const rawQueue = RM.reviewQueue(raw, structures, mine);
  ok(rawQueue.length >= 3 && rawQueue[0].structure !== null && rawQueue.at(-1).structure === null, 'review: structure by structure, the single sermons last');
  const firstRetreat = RM.stopIndex(RM.stopsOf(rawQueue), retreat.id);
  ok(RM.stopsOf(rawQueue)[firstRetreat].structure?.project.id === retreat.id, 'review: an address with a structure starts at its first stop');
  ok(rawQueue.every((g) => g.left === g.stops.reduce((n, s) => n + s.tasks.length, 0)) && RM.tasksLeft(rawQueue) > 50, 'review: what is left, per structure and in all');
  const pozlacani = raw.find((s) => s.title === 'Pozłacani czy ze złota');
  const pStop = RM.stopsOf(rawQueue).find((s) => s.id === pozlacani.id);
  const fieldTask = pStop.tasks.find((x) => x.kind === 'field');
  ok(fieldTask !== undefined && RM.proposedValue(fieldTask) !== '', 'review: a proposed field shows its value');
  mine.put([{ id: fieldTask.entry.id, kind: fieldTask.entry.kind, data: { ...fieldTask.entry.data, ...PR.checkedPatch(fieldTask.entry.kind, fieldTask.entry.data, { field: fieldTask.field }) } }]);
  const afterOne = RM.sermonTasks(SM.sermonsIn(mine, dayOf).find((s) => s.id === pozlacani.id), mine);
  eq(afterOne.length, pStop.tasks.length - 1, 'review: checking one field takes one task away');

  checkAll(mine);
  const sermons = SM.sermonsIn(mine, dayOf);
  const byId = new Map(sermons.map((s) => [s.id, s]));
  ok(sermons.every((s) => HM.statusOf(s, null) === 'checked') && HM.statusOf(sermons[0], new Map([[sermons[0].id, 'changed']])) === 'public', 'status: one mark — checked, public when a public edition exists');
  const queue = RM.reviewQueue(sermons, structures, mine);
  const left = RM.stopsOf(queue).flatMap((s) => s.tasks);
  eq([...new Set(left.map((x) => x.kind))], ['note'], 'review: after checking, the open notes "to improve" of 7 June are what is left');
  eq(left.length, 7, 'review: the seven notes of 7 June');

  /* == Counts ==================================================================================================== */
  const items = HM.archiveItems(sermons, mine.list.filter((e) => e.kind === 'text' && e.data.use !== 'block'), mine);
  const counts = HM.homeCounts(items, structures, null, 1);
  eq([counts.sermons, counts.structures, counts.others, counts.blocks], [sermons.length - 1, 2, 1, 1], 'counts: sermons (an article is not one), series, other texts, blocks');
  eq(counts.deliveries, sermons.reduce((n, s) => n + s.deliveries.length, 0), 'counts: deliveries are the deliveries of the sermons');
  ok(items.find((i) => i.id === 'art-2025').preached === false && items.find((i) => i.id === 'manu-2019').preached, 'archive: an article is a text of the archive, not a sermon');
  eq([HM.itemsFor('bez-nagrania', items, null).length, HM.itemsFor('kazania', items, null).length, HM.itemsFor('teksty', items, null).length], [counts.unrecorded, counts.sermons, counts.others], 'counts: each number is the length of its list');
  ok(before.toCheck > 0 && counts.toCheck === 0, 'counts: "to check" falls when checked');
  ok(items.some((i) => i.id === 'art-2025') && !items.some((i) => i.id === 'blk'), 'archive: an article is in the home; a building block is not a text of the archive');

  /* == The tree and the grid ======================================================================================= */
  const rModel = structures.find((x) => x.project.id === retreat.id);
  const tree = HM.structureTree(rModel, mine, byId);
  eq(tree.map((r) => [r.index, r.extra, r.free, r.children.length]), [[1, false, false, 3], [2, false, false, 3], [3, false, false, 3], [4, false, false, 3], [5, false, true, 0], [null, true, false, 0]], 'tree: four days of three audiences, a free day, the sermon for men beside the days');
  eq(tree[1].children.map((c) => [c.variant, c.sermon?.title]), [['children', 'Zgubiony — dzieci'], ['youth', 'Zgubiony — młodzież'], ['adults', 'Zgubiony — dorośli']], 'tree: day 2 → audience → sermon');
  eq(tree[5].audience, ['men'], 'tree: the extra sermon keeps its audience');
  const grid = HM.structureGrid(rModel, tree);
  eq([grid.shape, grid.columns.map((c) => c.key), grid.rows.length, grid.extras.length, grid.rows[4].cells.length, grid.rows[4].beside.map((b) => b.free)], ['across', ['children', 'youth', 'adults'], 5, 1, 0, [true]], 'grid: days across audiences; the free day is one free place');
  const facts = HM.structureFacts(rModel, mine, byId, null);
  eq([facts.places, facts.filled, facts.free], [14, 13, 1], 'facts: 13 of 14 places filled, 1 free');
  const roraty = structures.find((x) => x.project.key === 'roraty-2026');
  eq([HM.structureGrid(roraty, HM.structureTree(roraty, mine, byId)).shape, HM.structureGrid(roraty, HM.structureTree(roraty, mine, byId)).rows.length], ['along', 20], 'grid: Roraty along, 20 days');
  const singles = HM.singles(items);
  ok(singles.some((i) => i.id === 'manu-2019') && singles.every((i) => i.structures.length === 0), 'tree: the single sermons are those in no structure');
  eq(HM.byYearMonth(singles).map((y) => y.year).slice(-2), ['2019', ''], 'tree: singles by year, the newest first, those without a date last');

  /* == Calendar ==================================================================================================== */
  const june = HM.calendarOf(items).find((x) => x.month === '2026-06');
  const day7 = june.days.find((d) => d.date === '2026-06-07');
  eq([day7.entries.length, day7.entries[0].deliveries.map((d) => FM.clockOf(d.minute))], [1, ['11:00', '12:30']], 'calendar: 7 June shows two deliveries of one sermon, by time');

  /* == Droga ======================================================================================================= */
  const stations = X.ST.stationsIn(mine);
  const manu = items.find((i) => i.id === 'manu-2019');
  const w = HM.placeOfItem(manu, stations);
  eq([w.place, w.derived], ['Kraków-Mistrzowice', true], 'droga: a 2019 manuscript without a place belongs to Mistrzowice — derived');
  const way = HM.drogaOf(stations, items, structures);
  ok(way.find((p) => p.station?.id === 'st1').sermons.some((y) => y.year === '2019'), 'droga: the station holds its free sermons by year');
  ok(way.find((p) => p.station?.id === 'st2').structures.some((x) => x.project.id === retreat.id) && way.find((p) => p.station?.id === 'st2').texts.some((i) => i.id === 'art-2025'), 'droga: the retreat of 2026 and the article of 2025 stand at the station of their time');

  /* == Search ====================================================================================================== */
  const hits = HM.searchArchive('Ozeasz', items);
  const tHit = hits.find((h) => h.where === 'transcript' && h.at === 174);
  ok(tHit !== undefined && tHit.point === 'z4', 'search: a transcript hit at 2:54, where point z4 is spoken');
  ok(tHit.point === 'z4' && X.hitHref('MINE', tHit).includes('/transkrypt/') && X.hitHref('MINE', tHit).includes(tHit.delivery) && X.hitHref('MINE', tHit).endsWith('?t=174'), 'search: the hit knows its point; it opens Transkrypt of that delivery at that second (withMoment)');
  ok(HM.searchArchive('Koinonii', items).some((h) => h.item.id === 'art-2025'), 'search: other texts are found too');
  eq(HM.blockUses(mine.list.filter((e) => e.data.use === 'block'), mine)[0].count, 0, 'blocks: "used in N"');
  const topics = HM.topicsOf(items, []);
  ok(topics.some((x) => x.key === 'wspólnota' && x.items.length === 1), 'topics: with what uses them');

  /* == Not a book ================================================================================================== */
  const book = { id: 'book', kind: 'project', data: { projectType: 'book', title: 'Wewnątrz liturgii' } };
  mine.put([book, { id: 'ch1', kind: 'node', data: { project: 'book', order: 1, title: 'Rozdział 1', text: 'ch1t' } }, { id: 'ch1t', kind: 'text', data: { title: 'Rozdział 1', body: 'Tekst.' } }]);
  ok(HM.isSermonStructure(retreat.id, mine) && HM.isSermonStructure(roraty.project.id, mine) && !HM.isSermonStructure('book', mine), 'not a book: retreat and Roraty are sermon structures, the liturgy book is not');
  const ctx = (project) => ({ work: { reports: [], model: { dimensions: [], nodes: new Map(), fromOutline: false }, templates: new Map() }, project, href: (...r) => `#/w/${r.join('/')}`, library: { libraryId: 'MINE' } });
  const tabsSeries = html(X.createElement(X.WorkTabs, { ctx: ctx(retreat), tab: 'struktura', series: true }));
  const tabsBook = html(X.createElement(X.WorkTabs, { ctx: ctx(book), tab: 'przeglad' }));
  ok(!tabsSeries.includes('#/w/przeglad') && !tabsSeries.includes('#/w/plan') && !tabsSeries.includes('#/w/przebieg') && tabsSeries.includes(`kazania/cykle/${retreat.id}`), 'not a book: a series has no review, no plan of accepted parts, no course — and a way to its page');
  ok(tabsBook.includes('#/w/przeglad') && tabsBook.includes('#/w/plan'), 'not a book: a book keeps its workflow');
  const works = html(X.createElement(X.WorksList, { store: mine, library: { libraryId: 'MINE', writes: true } }));
  const worksPart = works.slice(0, works.indexOf('data-series-list'));
  ok(worksPart.includes('Wewnątrz liturgii') && !worksPart.includes('Ty mnie znasz') && works.includes('data-series-list="2"'), 'not a book: the list of works holds the book; the series stand apart with what they hold');
  ok(!works.slice(works.indexOf('data-series-list')).includes('Przyjęte') && !works.slice(works.indexOf('data-series-list')).includes('jednostek'), 'not a book: no "accepted x of y", no "written x of y units" for a series');

  /* == Drawing ===================================================================================================== */
  const desk = {
    me: { ring: null }, store: mine, library: { libraryId: 'MINE', areaId: 'area', name: 'Moje', writes: true }, sermons, byId, structures, dayOf, topics: [], places: [], lens: null, nameOf: () => null,
    targets: [], target: null, targetStore: null, setTarget: () => undefined, publications: new Map(), states: null, save: async () => true,
    stations, blocks: mine.list.filter((e) => e.data.use === 'block'), texts: mine.list.filter((e) => e.kind === 'text' && e.data.use !== 'block')
  };
  for (const [entryName, arg] of [['droga', []], ['kalendarz', ['2026']], ['kalendarz', ['2026-06']], ['cykle', []], ['cykle', [retreat.id]], ['cykle', [roraty.project.id]], ['tematy', []], ['tematy', ['wspólnota']], ['bloki', []], ['szukaj', ['Ozeasz']], ['szukaj', ['-', 'bez-nagrania']]]) {
    const out = html(X.createElement(X.SermonHome, { desk, entry: entryName, arg }));
    ok(out.includes(`data-home-entry="${entryName}"`) && !/sermonHome\.[a-z]/.test(words(out)), `drawing: ${entryName}/${arg.join('/')} draws, every word found`);
    if (entryName === 'cykle' && arg[0] === retreat.id) ok(out.includes('data-grid="across"') && (out.match(/data-grid-cell=/g) ?? []).length === 13 && out.includes('wolne'), 'drawing: the retreat page — 12 sermons in the grid and the one for men, the free day free');
    if (entryName === 'kalendarz' && arg[0] === '2026-06') ok((out.match(/data-cal-delivery=/g) ?? []).length === 2, 'drawing: the calendar of June shows both deliveries of 7 June');
    if (entryName === 'droga') ok(out.includes('data-station="st1"') && out.includes('data-station="st2"'), 'drawing: the way shows the stations');
  }
  const home = html(X.createElement(X.SermonHome, { desk, entry: 'cykle', arg: [] }));
  ok(home.includes('data-count="sermons"') && home.includes(`${sermons.length - 1} kaza`), 'drawing: the counts say what they count');
  const review = html(X.createElement(X.ReviewQueue, { desk, at: '' }));
  ok(review.includes('data-review-left="7"') && review.includes('Zostało 7 rzeczy') && !/sermonHome\.[a-z]/.test(words(review)), 'drawing: the review queue with its progress');

  console.log(`${checks} checks on the sermons home (folder, tree, counts, status, calendar, way, search, review, not a book, drawing)`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
