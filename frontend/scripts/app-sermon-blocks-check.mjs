/**
 * 2026-12-23 — BUILDING BLOCKS OF SERMONS (scriptorium/sermons/blockUsage.ts, blockPage/), without browser and service, on a
 * made-up fixture: a block „Historia o mango" with three points, sermons that include it (one leaves a point out, one takes
 * them in its own order, one is still planned), deliveries with coverage `z5/t1` …, a retreat with two days and a day with
 * two audience variants.
 *
 *   usage table      every use with its skip/order, per delivery per block point said/short/skipped/open/left and the stretch
 *   repeat warning   same place, same structure (any time), same audience; not: the same sermon, variants of one day, too old,
 *                    another place, later deliveries
 *   make a block     ids `z5` → `z5/z5`, `z5a` → `z5/z5a` in coverage, notes, `added.after`; board keeps the island `z5`;
 *                    the flat plan after it names the same ids the deliveries now use
 *   use a block      an include after a point's branch; a cycle is refused
 *   block page       draws the table (cells with stretches are buttons), the book section, nothing hard-coded
 *
 *   node scripts/app-sermon-blocks-check.mjs [--fixture <file.json>]   (the second form also writes the fixture, for a harness)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-sermon-blocks-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const S = `${app}scriptorium/sermons/`;
await writeFile(entry, `
export * as BU from '${S}blockUsage';
export * as BL from '${S}blocks';
export * as ST from '${S}stretch';
export { BlockPage } from '${S}blockPage/BlockPage';
export { sermonsIn } from '${S}sermonModel';
export { planOf } from '${app}scriptorium/sermon';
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
const { BU, BL, ST } = X;

/* -- the fixture (made up) ----------------------------------------------------------------------------------------------- */

const P = (id, text, extra = {}) => ({ id, text, ...extra });
const cov = (point, state, at) => ({ point, state, ...(at === undefined ? {} : { at }) });
export const FIXTURE = [
  { id: 'B1', kind: 'text', key: 'klocek/mango', data: { title: 'Historia o mango', use: 'block', topics: ['cierpliwość'], plan: [
    P('t1', 'Dziadek sadzi drzewo mango dla wnuków'), P('t2', 'Ogrodnik czeka i podlewa', { depth: 1 }), P('t3', 'Owoc przychodzi po latach')] } },
  /* S1 leaves out t2 */
  { id: 'S1', kind: 'text', key: 'kazanie/cierpliwosc', data: { title: 'Cierpliwość Boga', kinds: ['sunday'], date: '2026-05-10', plan: [
    P('a1', 'Wstęp: kto z nas umie czekać?'), P('z5', '', { include: 'B1', skip: ['t2'] }), P('a2', 'Bóg czeka na nas')] } },
  { id: 'D1a', kind: 'delivery', data: { texts: ['S1'], date: '2026-05-10', place: 'Kraków', audience: 'dorośli', duration: '5:00', coverage: [
    cov('a1', 'said', '0:00'), cov('z5/t1', 'said', '1:10'), cov('z5/t3', 'said', '2:30'), cov('a2', 'said', '4:00')] } },
  { id: 'D1b', kind: 'delivery', data: { texts: ['S1'], date: '2026-05-10', place: 'Kraków', audience: 'dorośli', duration: '4:00', coverage: [
    cov('a1', 'said', '0:00'), cov('z5/t1', 'said', '1:00'), cov('z5/t3', 'skipped'), cov('a2', 'said', '3:00')] } },
  /* S2 takes t3 before t1 */
  { id: 'S2', kind: 'text', key: 'kazanie/owoce', data: { title: 'Po owocach poznacie', kinds: ['sunday'], plan: [
    P('b1', 'Drzewo i owoc'), P('z2', '', { include: 'B1', order: ['t3', 't1'] }), P('b2', 'Jakie owoce we mnie?')] } },
  { id: 'D2', kind: 'delivery', data: { texts: ['S2'], date: '2026-09-13', place: 'Kraków', audience: 'adults', duration: '6:00', coverage: [
    cov('b1', 'said', '0:00'), cov('z2/t3', 'said', '0:40'), cov('z2/t1', 'short', '2:00'), cov('z2/t2', 'said', '2:20'), cov('b2', 'said', '3:30')] } },
  /* S3 is planned, at the same place */
  { id: 'S3', kind: 'text', key: 'kazanie/adwent', data: { title: 'Czekanie adwentowe', kinds: ['sunday'], date: '2026-12-27', place: 'Kraków', audience: ['adults'], plan: [
    P('c1', 'Adwent uczy czekać'), P('z9', '', { include: 'B1' })] } },
  /* S4: another place (no repeat), and long ago at the same place (too old) */
  { id: 'S4', kind: 'text', key: 'kazanie/inne', data: { title: 'Gdzie indziej', kinds: ['sunday'], plan: [P('z1', '', { include: 'B1' })] } },
  { id: 'D4a', kind: 'delivery', data: { texts: ['S4'], date: '2026-11-01', place: 'Gdańsk', audience: 'dorośli', coverage: [cov('z1/t1', 'said', '0:30')] } },
  { id: 'D4b', kind: 'delivery', data: { texts: ['S4'], date: '2024-01-07', place: 'Kraków', audience: 'dorośli', coverage: [cov('z1/t1', 'said', '0:30')] } },
  /* a retreat: day 1 and day 2 (the same structure: a repeat at any time), day 3 split by audience (variants: not repeats) */
  { id: 'R', kind: 'project', key: 'rekolekcje', data: { title: 'Rekolekcje', projectType: 'retreat', dimensions: [{ key: 'audience', name: 'Słuchacze', values: [{ key: 'children' }, { key: 'adults' }] }] } },
  { id: 'N1', kind: 'node', data: { project: ['R'], title: 'Dzień 1', order: 1, text: ['S5'] } },
  { id: 'N2', kind: 'node', data: { project: ['R'], title: 'Dzień 2', order: 2, text: ['S6'] } },
  { id: 'N3', kind: 'node', data: { project: ['R'], title: 'Dzień 3', order: 3, split: 'audience' } },
  { id: 'N3a', kind: 'node', data: { project: ['R'], parent: ['N3'], title: 'Dzieci', order: 1, variant: 'children', text: ['S7'] } },
  { id: 'N3b', kind: 'node', data: { project: ['R'], parent: ['N3'], title: 'Dorośli', order: 2, variant: 'adults', text: ['S8'] } },
  { id: 'S5', kind: 'text', data: { title: 'Dzień 1: siew', audience: ['youth'], plan: [P('y1', '', { include: 'B1' })] } },
  { id: 'D5', kind: 'delivery', data: { texts: ['S5'], date: '2023-03-03', audience: 'młodzież', coverage: [cov('y1/t3', 'said', '1:00')] } },
  { id: 'S6', kind: 'text', data: { title: 'Dzień 2: wzrost', date: '2026-03-04', audience: ['youth'], plan: [P('y2', '', { include: 'B1' })] } },
  { id: 'S7', kind: 'text', data: { title: 'Dzień 3: dzieci', plan: [P('k1', '', { include: 'B1' })] } },
  { id: 'D7', kind: 'delivery', data: { texts: ['S7'], date: '2026-03-05', place: 'Zakopane', coverage: [cov('k1/t1', 'said', '0:10')] } },
  { id: 'S8', kind: 'text', data: { title: 'Dzień 3: dorośli', date: '2026-03-05', place: 'Zakopane', plan: [P('k2', '', { include: 'B1' })] } },
  /* the book: a chapter includes the block, and a chapter the block was made from */
  { id: 'W', kind: 'project', data: { title: 'Wewnątrz liturgii' } },
  { id: 'WN', kind: 'node', data: { project: ['W'], title: '2.1.3 Czekanie', order: 1, text: ['C1'] } },
  { id: 'C1', kind: 'text', data: { title: 'Rozdział o czekaniu', plan: [P('r1', 'Czekanie w liturgii'), P('r2', '', { include: 'B1', skip: ['t3'] })] } },
  { id: 'C2', kind: 'text', data: { title: 'Rozdział o ogrodzie', parallels: [{ id: 'p1', ref: 'B1', relation: 'basis' }] } }
];

const out = process.argv.indexOf('--fixture');
if (out > 0 && process.argv[out + 1]) await writeFile(process.argv[out + 1], JSON.stringify(FIXTURE, null, 2));

function storeOf(list) {
  const s = {
    libraryId: 'LIB', revision: 1, list,
    all: () => list, get: (id) => list.find((e) => e.id === id), byKey: (k) => list.find((e) => e.key === k.replace(/^@/, '')),
    backlinks: (id) => list.filter((e) => e.id !== id && JSON.stringify(e.data).includes(`"${id}"`)), title: (e) => e.data.title ?? e.id,
    openFile: async () => null, subscribe: () => () => undefined
  };
  return s;
}
const look = storeOf(structuredClone(FIXTURE));
const get = (id) => look.get(id);

/* -- the usage table ------------------------------------------------------------------------------------------------------ */

const usage = BU.blockUsage(get('B1'), look);
assert.deepEqual(usage.columns.map((c) => c.id), ['t1', 't2', 't3'], 'columns: the block\'s points');
const use = (text) => usage.uses.find((u) => u.text.id === text);
const s1 = use('S1');
assert.equal(s1.via, 'z5');
assert.deepEqual(s1.skip, ['t2']);
assert.deepEqual(s1.plan.map((c) => [c.column, c.taken, c.place]), [['t1', true, 1], ['t2', false, null], ['t3', true, 2]], 'S1 takes t1, t3; leaves t2');
assert.equal(s1.deliveries.length, 2);
const d1a = s1.deliveries.find((d) => d.delivery.id === 'D1a');
assert.deepEqual(d1a.cells.map((c) => [c.path, c.state, c.at]), [['z5/t1', 'said', '1:10'], ['z5/t2', 'left', ''], ['z5/t3', 'said', '2:30']]);
assert.deepEqual([d1a.cells[0].stretch.from, d1a.cells[0].stretch.to], [70, 150], 'a cell plays exactly its stretch: 1:10 → 2:30');
assert.deepEqual([d1a.cells[2].stretch.from, d1a.cells[2].stretch.to], [150, 240], 't3: 2:30 → 4:00');
assert.deepEqual(d1a.whole, { from: 70, to: 240 }, 'the whole block in D1a');
const d1b = s1.deliveries.find((d) => d.delivery.id === 'D1b');
assert.deepEqual(d1b.cells.map((c) => c.state), ['said', 'left', 'skipped']);
assert.equal(d1b.cells[2].stretch, null, 'a skipped point has no stretch');
const s2 = use('S2');
assert.deepEqual(s2.order, ['t3', 't1']);
assert.deepEqual(s2.plan.map((c) => [c.column, c.place]), [['t1', 2], ['t2', 3], ['t3', 1]], 'S2: own order, t3 first (t2 follows t1, its parent)');
const d2 = s2.deliveries[0];
assert.deepEqual(d2.cells.map((c) => [c.state, c.spoken]), [['short', 2], ['said', 3], ['said', 1]], 'spoken order inside the block');
assert.equal(use('S7').deliveries[0].cells[0].state, 'said');
const c1 = use('C1');
assert.ok(c1 !== undefined && c1.deliveries.length === 0, 'a chapter of the book is a use without deliveries');
assert.deepEqual(c1.plan.map((c) => c.taken), [true, true, false]);
assert.equal(usage.texts, 9, 'used in 9 texts: S1–S8 and the chapter C1 (blocks do not count)');
assert.equal(usage.saidTimes.get('t1'), 6, 't1 said in D1a, D1b, D2 (short), D4a, D4b, D7');
assert.equal(usage.saidTimes.get('t3'), 3, 't3: D1a, D2, D5');
const der = BU.derivationsOf(get('B1'), look);
assert.deepEqual(der.map((d) => [d.text.id, d.relation]), [['C2', 'basis']], 'C2 is the basis of the block');

/* -- the repeat warning --------------------------------------------------------------------------------------------------- */

const s3 = get('S3');
const l3 = BU.listenersOfText(s3, look, [], '2026-12-23');
assert.deepEqual([l3.date, l3.place], ['2026-12-27', 'Kraków']);
const r3 = BU.repeatsFor(s3, l3, look);
assert.deepEqual(r3.map((r) => [r.delivery.id, r.why, r.points.join(',')]), [['D2', 'place', 't1,t2,t3'], ['D1a', 'place', 't1,t3'], ['D1b', 'place', 't1']],
  'the planned sermon: D2 and both 10 May Masses at Kraków; not Gdańsk, not 2024');
const r1 = BU.repeatsFor(get('S1'), BU.listenersOfDelivery(get('D1b'), get('S1'), look), look);
assert.deepEqual(r1, [], 'the 12:30 Mass after the 11:00 one is not a repeat (the same sermon); D2 is later');
const r2 = BU.repeatsFor(get('S2'), BU.listenersOfDelivery(get('D2'), get('S2'), look), look);
assert.deepEqual(r2.map((r) => [r.delivery.id, r.points.join(',')]), [['D1a', 't1,t3'], ['D1b', 't1']], 'S2 in September: May was 4 months ago');
const r6 = BU.repeatsFor(get('S6'), BU.listenersOfText(get('S6'), look), look);
assert.deepEqual(r6.map((r) => [r.delivery.id, r.why]), [['D5', 'structure']], 'retreat day 1 three years ago: the same structure counts at any time');
const r8 = BU.repeatsFor(get('S8'), BU.listenersOfText(get('S8'), look), look);
assert.deepEqual(r8, [], 'the children\'s variant of the same day is not a repeat');
assert.equal(BU.monthsBefore('2026-03-31', 1), '2026-02-28');

/* -- make a block from this ------------------------------------------------------------------------------------------------ */

const text = { id: 'M', kind: 'text', data: {
  title: 'Złoto', plan: [P('z4', 'Ozeasz'), P('z5', 'Historia o mango', { short: 'Mango' }), P('z5a', 'Cierpliwość ogrodnika', { depth: 1 }), P('z6', 'Escrivá')],
  board: { groups: [{ id: 'g4', title: 'Ćwiczenie', points: ['z5', 'z5a', 'z6'] }], links: [{ id: 'l4', from: 'z5', to: 'z4', kind: 'illustrates' }, { id: 'l9', from: 'z5a', to: 'z6', kind: 'leads' }], pins: { z5: { x: 1, y: 2 }, z5a: { x: 3, y: 4 } }, ways: [{ id: 'w1', name: 'lekcja', points: ['z4', 'z5', 'z5a'] }] },
  improve: [{ id: 'i5', kind: 'slip', point: 'z5a', text: 'urwane zdanie' }, { id: 'i6', kind: 'unclear', point: 'z5', text: 'dłużej' }],
  body: '{point=z4} Ozeasz mówi.\n\n{point=z5} Mango.\n\n{point=z5a} Ogrodnik.'
} };
const mk = storeOf([text,
  { id: 'MD1', kind: 'delivery', data: { texts: ['M'], date: '2026-06-07', coverage: [cov('z4', 'said', '2:54'), cov('z5', 'said', '4:12'), cov('z5a', 'said', '4:44'), cov('z6', 'skipped')], added: [{ text: 'o cierpliwości', after: 'z5a' }] } },
  { id: 'MD2', kind: 'delivery', data: { texts: ['M'], date: '2026-06-07', coverage: [cov('z4', 'said', '3:00')] } }]);
assert.equal(BU.makeBlock(text, ['z5a', 'z6'].slice(0, 0), 'NB', mk), 'empty');
assert.equal(BU.makeBlock(text, ['z4', 'z6'], 'NB', mk), 'notContiguous', 'z4 and z6 with z5 between them');
const made = BU.makeBlock(text, ['z5'], 'NB', mk, { title: 'Historia o mango' });
assert.equal(typeof made, 'object');
assert.deepEqual(made.block.plan.map((p) => [p.id, p.depth ?? 0]), [['z5', 0], ['z5a', 1]], 'the block keeps the own ids');
assert.equal(made.block.use, 'block');
assert.deepEqual(made.block.parallels, [{ id: 'r1', ref: 'M', relation: 'derived' }]);
assert.deepEqual(made.plan.map((p) => [p.id, p.include ?? null]), [['z4', null], ['z5', 'NB'], ['z6', null]], 'z5 is the include now');
assert.equal(made.include.short, 'Mango');
assert.deepEqual(Object.fromEntries(made.moved), { z5: 'z5/z5', z5a: 'z5/z5a' });
assert.equal(made.deliveries.length, 1, 'only MD1 named moved points');
assert.deepEqual(made.deliveries[0].data.coverage.map((c) => c.point), ['z4', 'z5/z5', 'z5/z5a', 'z6']);
assert.equal(made.deliveries[0].data.added[0].after, 'z5/z5a');
assert.deepEqual(made.textPatch.board.groups[0].points, ['z5', 'z6'], 'the island stays in its group, points inside it leave');
assert.deepEqual(made.textPatch.board.links.map((l) => [l.from, l.to]), [['z5', 'z4'], ['z5/z5a', 'z6']]);
assert.deepEqual(Object.keys(made.textPatch.board.pins), ['z5', 'z5/z5a']);
assert.deepEqual(made.textPatch.board.ways[0].points, ['z4', 'z5', 'z5/z5a']);
assert.deepEqual(made.textPatch.improve.map((n) => n.point), ['z5/z5a', 'z5/z5']);
assert.equal(made.textPatch.body, '{point=z4} Ozeasz mówi.\n\n{point=z5} Mango.\n\n{point=z5/z5a} Ogrodnik.');
/* after saving: the flat plan names exactly the ids the deliveries now use — old coverage still maps */
const after = storeOf([{ ...text, data: { ...text.data, ...made.textPatch } }, { id: 'NB', kind: 'text', data: made.block }, ...made.deliveries.map((d) => ({ id: d.id, kind: 'delivery', data: d.data }))]);
const flatIds = BL.flatPlan(after.get('M'), after).map((p) => p.id);
assert.deepEqual(flatIds, ['z4', 'z5', 'z5/z5', 'z5/z5a', 'z6']);
for (const c of made.deliveries[0].data.coverage) assert.ok(flatIds.includes(c.point), `coverage ${c.point} is a point of the plan`);
const nbUse = BU.blockUsage(after.get('NB'), after).uses[0];
assert.deepEqual(nbUse.deliveries[0].cells.map((c) => [c.path, c.state, c.at]), [['z5/z5', 'said', '4:12'], ['z5/z5a', 'said', '4:44']], 'the new block\'s table starts with the 7 June delivery');
/* a run through a nested include: z3/a1 → z5/z3/a1 */
const nest = { id: 'M2', kind: 'text', data: { plan: [P('z3', '', { include: 'B1' }), P('z4', 'po')] } };
const nestStore = storeOf([nest, get('B1'), { id: 'MD3', kind: 'delivery', data: { texts: ['M2'], coverage: [cov('z3/t1', 'said', '0:05')] } }]);
const nestMade = BU.makeBlock(nest, ['z3', 'z4'], 'NB2', nestStore);
assert.deepEqual(nestMade.deliveries[0].data.coverage.map((c) => c.point), ['z3/z3/t1'], 'nested ids move under the head');

/* -- use a block, cycles -------------------------------------------------------------------------------------------------- */

const plan = X.planOf(text.data);
const withBlock = BU.insertInclude(plan, 1, 'B1', 'pnew');
assert.deepEqual(withBlock.map((p) => [p.id, p.depth]), [['z4', 0], ['z5', 0], ['z5a', 1], ['pnew', 0], ['z6', 0]], 'after z5 and the point below it');
assert.deepEqual(BU.insertInclude(plan, -1, 'B1', 'pend').at(-1).id, 'pend');
assert.equal(BU.cycleWith('M', withBlock, look), null);
const cyc = storeOf([...structuredClone(FIXTURE)]);
const blockPlan = X.planOf(cyc.get('B1').data);
assert.deepEqual(BU.cycleWith('B1', BU.insertInclude(blockPlan, -1, 'B1', 'self'), cyc), ['B1', 'B1'], 'a block cannot include itself');
cyc.list.push({ id: 'B2', kind: 'text', data: { title: 'Drugi', use: 'block', plan: [P('q1', '', { include: 'B1' })] } });
assert.deepEqual(BU.cycleWith('B1', BU.insertInclude(blockPlan, -1, 'B2', 'loop'), cyc), ['B1', 'B2', 'B1'], 'B1 → B2 → B1 is refused');
assert.deepEqual(BU.moveInOrder(get('B1'), [], 't3', -1), ['t3', 't1']);
assert.deepEqual(BU.moveInOrder(get('B1'), ['t3', 't1'], 't3', 1), [], 'the natural order is stored as []');

/* -- review fixes (2026-12-23) ---------------------------------------------------------------------------------------------- */

/* (4) a block others include cannot be cut: their coverage (y4/t3) and skips would point at the wrong points */
const usedStore = storeOf([
  { id: 'BB', kind: 'text', data: { title: 'B', use: 'block', plan: [P('t1', 'jeden'), P('t3', 'trzy', { note: 'stara notatka' }), P('t3a', 'pod trzy', { depth: 1 })] } },
  { id: 'U', kind: 'text', data: { title: 'U', plan: [P('y4', '', { include: 'BB', skip: ['t3a'] })] } },
  { id: 'UD', kind: 'delivery', data: { texts: ['U'], coverage: [cov('y4/t3', 'said', '1:00')] } }]);
assert.equal(BU.makeBlock(usedStore.get('BB'), ['t3'], 'NB3', usedStore), 'used', 'make-a-block on a used block is refused');
assert.deepEqual(BU.includersOfText('BB', usedStore).map((e) => e.id), ['U']);
/* … and a free one keeps every field of its points (pointData: the old note too) */
const free = storeOf([usedStore.get('BB')]);
const freeMade = BU.makeBlock(free.get('BB'), ['t3'], 'NB3', free);
assert.equal(freeMade.block.plan[0].note, 'stara notatka', 'the new block keeps the point\'s note');
assert.deepEqual(freeMade.textPatch.plan.map((p) => Object.keys(p).sort().join()), ['id,text', 'id,include,text'], 'the text\'s plan is stored as plan data (no empty fields)');

/* (5) coverage on an include point's own id is an unknown row (kept), not a row and not dropped */
const s1flat = BL.flatPlan(get('S1'), look, { keepSkipped: true });
const lay = BU.coverageLayout(s1flat, [cov('z5', 'said', '1:00'), cov('z5/t1', 'said', '1:10'), cov('z5/t2', 'said', '2:00')]);
assert.deepEqual(lay.orphans.map((c) => c.point), ['z5'], 'z5 (the include itself) is unknown');
assert.deepEqual(lay.rows.map((p) => p.id), ['a1', 'z5/t1', 'z5/t2', 'z5/t3', 'a2'], 'a left-out point with coverage shows; the include is a heading');
assert.deepEqual(BU.coverageLayout(s1flat, []).rows.map((p) => p.id), ['a1', 'z5/t1', 'z5/t3', 'a2']);

/* (8) one save: the block, the text with its new plan, the moved deliveries */
const saves = BU.makeBlockSaves(text, made, 'NB');
assert.deepEqual(saves.map((x) => [x.id, x.kind]), [['NB', 'text'], ['M', 'text'], ['MD1', 'delivery']]);
assert.deepEqual(saves[1].data.plan.map((p) => p.id), ['z4', 'z5', 'z6']);
assert.equal(saves[1].data.plan[1].include, 'NB');

/* (9) another block for an include: a new id, so old coverage z5/t1 does not count for the new block's t1 */
const swapped = BU.changeInclude(X.planOf(get('S1').data), 'z5', 'B2x', 'z5n');
assert.deepEqual(swapped.map((p) => [p.id, p.include ?? null, (p.skip ?? []).length]), [['a1', null, 0], ['z5n', 'B2x', 0], ['a2', null, 0]]);
const swapStore = storeOf([{ ...get('S1'), data: { ...get('S1').data, plan: swapped } }, { id: 'B2x', kind: 'text', data: { title: 'Inny', use: 'block', plan: [P('t1', 'inne t1')] } }]);
const swapLay = BU.coverageLayout(BL.flatPlan(swapStore.get('S1'), swapStore, { keepSkipped: true }), [cov('z5/t1', 'said', '1:10')]);
assert.deepEqual(swapLay.orphans.map((c) => c.point), ['z5/t1'], 'old coverage of the replaced block is unknown, not the new block\'s t1');

/* -- the block page draws ------------------------------------------------------------------------------------------------- */

const sermons = X.sermonsIn(look);
const desk = { store: look, library: { libraryId: 'LIB' }, byId: new Map(sermons.map((s) => [s.id, s])), stations: [], sermons };
const html = X.renderToStaticMarkup(X.createElement(X.BlockPage, { desk, blockId: 'B1' }));
assert.match(html, /data-block-page="B1"/);
assert.match(html, /Historia o mango/);
assert.equal((html.match(/data-delivery="/g) ?? []).length, 7, 'one row per delivery (D1a, D1b, D2, D4a, D4b, D5, D7)');
assert.match(html, /data-cell="z5\/t1"/);
assert.ok((html.match(/class="sb-cell-in sb-play"/g) ?? []).length >= 8, 'cells with a stretch are buttons');
assert.match(html, /data-derivation="basis"/);
assert.match(html, /Rozdział o czekaniu/, 'the chapter that includes it');
assert.doesNotMatch(html, /sermonBlocks\./, 'no key without words');
const missing = X.renderToStaticMarkup(X.createElement(X.BlockPage, { desk, blockId: 'nope' }));
assert.match(missing, /data-block-page="missing"/);

await rm(workspace, { recursive: true, force: true });
console.log('app-sermon-blocks-check: usage table, repeat warning, make a block, use a block, cycles, block page — ok');
