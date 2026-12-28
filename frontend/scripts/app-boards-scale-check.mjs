/**
 * 2026-12-28 — BOARDS IN A LARGE BASE AND BESIDE A WORLD (`src/app/cogita/boards/`), without a browser, everything made up:
 *
 *   beside a world   a base with towers gets the boards of the example: its towers, their ways, what is learned and the check of the world
 *                    stay exactly as they were
 *   measured         300 deliveries with 25 passages each, 3 000 cards, 600 boards: how long the map of the base, everything that was said,
 *                    one board with its picture, a question with its answers, the check of a sermon and the map for an assistant take
 *
 *   node scripts/app-boards-scale-check.mjs            (LIMIT=4 allows four times as long on a slow machine)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-boards-scale-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { planImport, applyImport } from '${app}cogita/json';
export { worldChecks } from '${app}cogita/worldChecks';
export { readWorld } from '${app}cogita/worldmap/wmGraph';
export { worldInputOf } from '${app}cogita/worldmap/wmInput';
export { CogitaLibrary } from '${app}cogita/store';
export { settle, yesTo } from '${app}cogita/boards/settle';
export { overlay } from '${app}cogita/boards/proposal';
export { boardWorld } from '${app}cogita/boards/boardWorld';
export { movesOf } from '${app}cogita/boards/join';
export { schemeOf } from '${app}cogita/boards/boardScheme';
export { boardsForAi } from '${app}cogita/boards/boardsForAi';
export { givenIn, saidAll } from '${app}scriptorium/sermons/passages/said';
export { sermonCheck, sheetOf, cardsWaiting } from '${app}scriptorium/sermons/passages/check/checkModel';
export { layoutScheme } from '${app}pages/motion/scene/scheme/layout';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };
const read = async (path) => JSON.parse(await readFile(join(process.cwd(), '..', path), 'utf8'));
const boardsDoc = (await read('templates/sermons/przyklad-tablice.json')).parts.find((p) => p.part === 'knowledge').document;

/* == beside a world ==================================================================================================================== */
{
  const made = await m.memoryBase(await read('templates/cogita/przyklad-swiat.json'), { libraryId: '30000000-0000-4000-8000-000000000001', areaId: 'a' });
  assert.ok(!('error' in made), made.error);
  const lib = made.writer;
  const picture = async () => {
    const { cards } = await lib.cards();
    const world = m.readWorld(m.worldInputOf(lib, cards));
    const check = m.worldChecks(lib, { cards });
    return {
      learned: cards.map((c) => c.id ?? c.key).sort(), towers: world.order.map((x) => JSON.stringify([x, world.requires(x), world.places.get?.(x)])).sort(),
      findings: check.findings.map((f) => `${f.code}|${f.weight}|${f.entity?.name ?? ''}|${f.tower?.name ?? ''}|${f.message}`).sort(), size: check.size
    };
  };
  const before = await picture();
  ok(before.towers.length > 0 && before.learned.length > 0, `a world with ${before.towers.length} towers and ${before.learned.length} things to learn`);
  const plan = m.planImport(lib, boardsDoc);
  assert.ok(!('error' in plan), plan.error);
  await m.applyImport(lib, plan, () => undefined);
  const waiting = await picture();
  eq(waiting, before, 'while the boards wait, nothing of the world is different');
  const answers = m.settle(lib.store.all(), m.yesTo([...m.overlay(lib.store.all()).pending.keys()]));
  await lib.store.saveAll(answers.save, undefined, answers.remove);
  ok(lib.docs('board').length === boardsDoc.boards.length && m.overlay(lib.store.all()).pending.size === 0, 'every board is accepted');
  const after = await picture();
  eq(after.towers, before.towers, 'the towers and their ways are the same');
  eq(after.learned, before.learned, 'the same things are learned');
  eq(after.findings, before.findings, 'the check of the world says the same');
  eq(after.size, before.size, 'and counts the same');
}

/* == measured ========================================================================================================================== */
{
  const CARDS = 3000, BOARDS = 600, DELIVERIES = 300, PASSAGES = 25;
  const id = (group, n) => `${group}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const base = new m.MemoryStore('40000000-0000-4000-8000-000000000001', 'a');
  const desk = new m.MemoryStore('40000000-0000-4000-8000-000000000002', 'a');
  const first = new m.CogitaLibrary(base, true);
  const plan = m.planImport(first, { ...boardsDoc, entities: [], boards: [] });
  assert.ok(!('error' in plan), plan.error);
  await m.applyImport(first, plan, () => undefined);
  const kindOf = (as) => base.all().find((e) => e.kind === 'kind' && e.data.boards?.as === as);
  const [thought, question] = [kindOf('card'), kindOf('issue')];
  const words = (e) => (e.data.fields.find((f) => f.required) ?? e.data.fields[0]).key;
  const sample = boardsDoc.boards.find((b) => b.form === 'chain') ?? boardsDoc.boards[0];
  const place = sample.items.find((i) => i.card).place;
  const rows = [];
  for (let i = 0; i < 100; i += 1) rows.push({ id: id(5, i), kind: 'entity', data: { _kinds: [question.id], [words(question)]: `Invented question ${i}?`, _ref: `q/${i}` } });
  for (let i = 0; i < CARDS; i += 1) rows.push({ id: id(6, i), kind: 'entity', data: { _kinds: [thought.id], [words(thought)]: `invented thought ${i}`, _ref: `c/${i}` } });
  for (let b = 0; b < BOARDS; b += 1) {
    const items = Array.from({ length: 5 }, (_, k) => ({ id: `n${k}`, place, card: id(6, (b * 5 + k) % CARDS) }));
    if (b % 6 === 0) items[4] = { id: 'n4', place, board: id(7, b + 1) };
    rows.push({ id: id(7, b), kind: 'board', data: { name: `Invented board ${b}`, short: 'A sentence made up for the measure', form: sample.form, about: [id(5, b % 100)], depth: 1 + (b % 3), items } });
  }
  await base.saveAll(rows);
  const said = [];
  for (let d = 0; d < DELIVERIES; d += 1) {
    said.push({ id: id(8, d), kind: 'text', data: { title: `Invented sermon ${d}`, date: `20${String(10 + (d % 15))}-05-0${1 + (d % 9)}`, status: 'final', boards: [{ id: 'b1', board: id(7, d * 2), role: 'main' }], issues: [{ id: 'i1', issue: id(5, d % 100), role: 'main' }] } });
    said.push({ id: id(9, d), kind: 'delivery', data: { texts: [id(8, d)], date: `20${String(10 + (d % 15))}-05-0${1 + (d % 9)}`, duration: 1500, transcript: 'invented words '.repeat(1200), passages: Array.from({ length: PASSAGES }, (_, p) => ({ id: `p${p}`, from: p * 50, to: p * 50 + 40, quote: 'invented words', on: [{ board: id(7, d * 2), item: `n${p % 5}` }], issues: [{ issue: id(5, (d + p) % 100), role: p % 3 === 0 ? 'core' : 'support' }], ...(d === 0 ? { proposed: 'yes' } : {}) })) } });
  }
  await desk.saveAll(said);
  const lib = new m.CogitaLibrary(base, true);
  const slow = Number(process.env.LIMIT ?? '1');
  const measured = [];
  const time = (what, limit, run) => { const t0 = performance.now(); const out = run(); const ms = performance.now() - t0; measured.push(`${what} ${ms.toFixed(ms < 10 ? 1 : 0)} ms`); ok(ms <= limit * slow, `${what}: ${ms.toFixed(0)} ms, at most ${limit * slow}`); return out; };
  const world = time('the map of the base', 1500, () => m.boardWorld(lib));
  ok(world.boards.size === BOARDS && world.cards().length === CARDS && world.issues.size === 100, `${world.boards.size} boards, ${world.cards().length} cards, ${world.issues.size} questions`);
  const moves = m.movesOf(base.all());
  const all = time('everything that was said', 1500, () => m.saidAll(m.givenIn([desk]), world.board, moves));
  ok(all.sermons.length === DELIVERIES, 'every sermon is there');
  const board = world.board(id(7, 0));
  const scheme = time('one board, its words', 100, () => m.schemeOf(board, world));
  time('one board, its picture', 400, () => m.layoutScheme(scheme, { width: 390, height: 700 }));
  const places = time('where a card was said', 1500, () => all.card(id(6, 1)));
  ok(places.length >= 1, 'a card knows its sermon');
  time('the same again', 50, () => all.card(id(6, 2)));
  const answers = time('all answers to a question', 1500, () => all.issue(id(5, 3)).map((a) => a.pieces(false)));
  ok(answers.length > 0, 'a question has its answers');
  const text = desk.own(id(8, 0));
  const check = time('the check of one sermon', 1000, () => m.sermonCheck({ text: m.sheetOf(text, [desk]), deliveries: [m.sheetOf(desk.own(id(9, 0)), [desk])], world, dataOf: (x) => base.own(x)?.data, moves, said: all }));
  ok(check.steps !== undefined || check.left !== undefined, 'the check has its steps');
  time('which sermons still wait for a card', 1500, () => m.cardsWaiting(desk.all().filter((e) => e.kind === 'text'), world, (x) => base.own(x)?.data, moves, all));
  const map = time('the map for an assistant', 3000, () => m.boardsForAi(lib));
  console.log(`measured with ${DELIVERIES} deliveries (${DELIVERIES * PASSAGES} passages), ${CARDS} cards, ${BOARDS} boards:\n  ${measured.join('\n  ')}\n  the map for an assistant: ${Math.round(JSON.stringify(map).length / 1024)} KB`);
}

console.log(`boards beside a world, and many of them: ${checks} checks passed`);
await rm(workspace, { recursive: true, force: true });
