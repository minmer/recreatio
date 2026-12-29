/**
 * 2026-12-29 — THE SAMPLE WORLD (`templates/orbis/sample/`): the Lexicon, the base "Light and Shadow" and the layer "Light in Photography" upon it,
 * imported file by file as an author would, through the real plan and the real store on a service in the memory.
 *
 *   1  every file: no error, no warning (but that the Lexicon has still to be chosen); the same again changes nothing
 *   2  export → import changes nothing, for both layers; the whole into an empty one gives the same world
 *   3  what a sample has to show: regions, towers, entrances, bridges, connecting questions, covers across levels
 *   4  every question can be answered right, and every line of a mistake table is hit by an answer
 *   5  the texts: short slides, options about equally long; drawings that fit a phone; what they name in the Lexicon is there
 *
 *   node scripts/app-orbis-sample-check.mjs
 */
import { readdir, readFile } from 'node:fs/promises';
import { check, finish, importInto, M, start, stateOf, still, stopped } from './orbis-import-kit.mjs';

const folder = new URL('../../templates/orbis/sample/', import.meta.url);
const names = (await readdir(folder)).filter((n) => n.endsWith('.json')).sort();
const docs = new Map();
for (const name of names) docs.set(name, JSON.parse(await readFile(new URL(name, folder), 'utf8')));
const of = (handle) => [...docs.values()].filter((d) => [d].flat()[0].collection === handle);

try {
/* == 1. Importing ============================================================================================================ */
const everything = async (layer, files, beneath = []) => {
  let l = layer;
  for (const file of files) {
    const { layer: next, p } = await importInto([...beneath, l], [file].flat());
    check(`${[file].flat()[0].collection}: ${[file].flat().map((d) => d.region?.name ?? d.tower?.name ?? 'the world').join(', ')} — no warning`, p.warnings.filter((w) => w.code !== 'shelfOpen').map((w) => M.findingLine(w)), []);
    l = next;
  }
  for (const file of files) check('… the same again changes nothing', (await M.plan([file].flat(), stateOf([...beneath, l]))).empty);
  return l;
};
const daylight = await everything(start('base', 'daylight'), of('daylight'));
const studio = await everything(start('upper', 'studio', { library: 'base', state: daylight.world.data.state }), of('studio'), [daylight]);
const below = stateOf([daylight]), state = stateOf([daylight, studio]);
const { world } = state;
check('both worlds are whole', [below.world.problems, world.problems], [[], []]);
check('all files at once', (await M.plan(of('daylight').flat(), stateOf([start('once', 'daylight')]))).errors, []);

/* == 2. Exporting ============================================================================================================ */
const exported = async (s) => [M.exportWorld(s), ...await Promise.all(M.exportedRegions(s).map((r) => M.exportRegion(s, r)))];
for (const [name, layers, empty] of [['daylight', [daylight], start('base', 'daylight')], ['studio', [daylight, studio], start('upper', 'studio', { library: 'base', state: daylight.world.data.state })]]) {
  const out = await exported(stateOf(layers));
  const p = await M.plan(JSON.parse(JSON.stringify(out)), stateOf(layers));
  check(`${name}: the export changes nothing`, [p.errors, p.warnings.filter((w) => w.code !== 'shelfOpen'), p.empty], [[], [], true]);
  const fresh = out.map(({ state: _, ...d }) => d);
  const again = (await importInto([...layers.slice(0, -1), empty], fresh)).layer;
  const back = (await exported(stateOf([...layers.slice(0, -1), again]))).map(({ state: _, ...d }) => d);
  const sorted = (list) => list.map((d) => JSON.stringify(d)).sort();
  check(`${name}: the export into an empty layer gives the same export`, sorted(back), sorted(fresh));
}
check('the base knows nothing of the layer above', JSON.stringify(still(daylight)).includes('studio'), false);

/* == 3. What it shows ======================================================================================================== */
const towers = [...docs.values()].flat().flatMap((d) => (d.towers ?? []).map((t) => ({ ...t, of: d.collection })));
const [base, upper] = ['daylight', 'studio'].map((h) => towers.filter((t) => t.of === h));
const own = upper.filter((t) => !t.name.includes(':')), added = upper.filter((t) => t.name.includes(':'));
const towersOf = (q, here) => new Set(q.groups.map((g) => (g.includes('/') ? g.split('/')[0] : here))).size;
const connecting = (list) => list.flatMap((t) => (t.questions ?? []).filter((q) => towersOf(q, t.name.replace(/^.*:/, '')) > 1));
const regions = [...below.world.regions.values()];
check('regions and one within another', [regions.length >= 3, regions.filter((r) => r.parent !== null).length], [true, 1]);
check('12 to 16 towers in the base, 4 above', [base.length >= 12 && base.length <= 16, own.length], [true, 4]);
check('3 to 6 groups in every tower', [...base, ...own].filter((t) => t.groups.length < 3 || t.groups.length > 6).map((t) => t.name), []);
const perGroup = [...base, ...own].reduce((n, t) => n + t.questions.length, 0) / [...base, ...own].reduce((n, t) => n + t.groups.length, 0);
check('about 1.5 to 2 questions for a group', perGroup >= 1.5 && perGroup <= 2.1);
check('three towers with several entrances, two bridges', [base.filter((t) => t.entrances.length > 1).length, base.flatMap((t) => t.bridges ?? []).length], [3, 2]);
check('four connecting questions, one of them over three towers', [connecting(base).length, Math.max(...connecting(base).map((q) => new Set(q.groups.map((g) => g.split('/').slice(0, -1).join())).size))], [4, 3]);
check('added above: an entrance, two groups, a connecting question', [added.flatMap((t) => t.entrances ?? []).length, added.flatMap((t) => t.groups ?? []).length, connecting(added).length], [1, 2, 1]);
const forms = new Set(towers.flatMap((t) => (t.questions ?? []).map((q) => q.ask.form)));
check('various forms', [...forms].sort(), ['many', 'match', 'number', 'one', 'order', 'truefalse']);
/** A covers b, b covers c: the longest way of written covers from one group to the next. */
const covers = new Map();
for (const t of base) for (const q of t.questions) for (const g of q.groups) {
  const full = (x) => (x.includes('/') ? x : `${t.name}/${x}`);
  covers.set(full(g), [...(covers.get(full(g)) ?? []), ...Object.keys(q.covers ?? {}).map(full)]);
}
const depth = (g) => Math.max(0, ...(covers.get(g) ?? []).map((x) => 1 + depth(x)));
check('covers across at least two levels', Math.max(...[...covers.keys()].map(depth)) >= 2);

/* == 4. Every question ======================================================================================================= */
const orders = (list) => (list.length < 2 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest])));
const subsets = (n) => [...Array(2 ** n)].map((_, m) => [...Array(n).keys()].filter((i) => (m >> i) & 1));
/** All answers somebody could give (for a number: those of the table and the right one). */
function answers(card, q) {
  const a = card.answer;
  switch (a.form) {
    case 'one': return a.options.map((_, i) => i);
    case 'many': return subsets(a.options.length).filter((s) => s.length > 0);
    case 'truefalse': return [true, false];
    case 'number': return [String(q.ask.answers[0]), ...q.mistakes.map((m) => m.answer.slice(m.answer.indexOf(':') + 1))];
    case 'order': return orders([...q.ask.items]);
    case 'match': return orders(a.right.map((_, i) => i)).map((o) => o.map((r, l) => [l, r]));
    default: throw new Error(`form ${a.form}`);
  }
}
let questions = 0, lines = 0;
for (const layer of [daylight, studio]) for (const region of layer.regions.values()) for (const ref of region.data.packs) for (const t of (await state.file(layer.library, ref, 'pack')).towers) for (const q of t.questions) {
  const name = `${world.towers.get(t.id).name}/${q.name}`;
  const card = M.cardOf(q, 'seed', 'en');
  questions += 1; lines += q.mistakes.length;
  if (card === null) { check(`${name} has a card`, false); continue; }
  let right = 0;
  const hit = new Set();
  for (const given of answers(card, q)) {
    const outcome = M.checkCard(card, given);
    if (outcome.correct) right += 1; else hit.add(M.matchMistake(q.ask, q.mistakes, given, outcome, { card, language: 'en', world: 'en' }));
  }
  const missed = q.mistakes.filter((m) => !hit.has(m.answer)).map((m) => m.answer);
  if (right !== 1 || missed.length > 0 || q.mistakes.length === 0) check(`${name}: one right answer, every mistake hit`, [right, missed, q.mistakes.length > 0], [1, [], true]);
}
check(`${questions} questions with ${lines} known mistakes: each answered right in one way, every mistake hit`, questions > 80 && lines > 160);

/* == 5. The texts ============================================================================================================= */
const slides = towers.flatMap((t) => [...(t.slides ?? []), ...(t.entrances ?? []).flatMap((e) => e.slides ?? []), ...(t.bridges ?? []).flatMap((b) => b.slides ?? [])].map((s) => ({ ...s, at: `${t.name}/${s.name}` })));
check('no slide has more than 75 words', slides.filter((s) => s.text.split(/\s+/).filter((w) => /\w/.test(w)).length > 75).map((s) => s.at), []);
check('options differ by 8 characters at most, and the right one is never the longest by more than 3', towers.flatMap((t) => (t.questions ?? []).filter((q) => q.ask.form === 'one' && (() => {
  const n = q.ask.options.map((o) => o.length), [first, ...rest] = n;
  return Math.max(...n) - Math.min(...n) > 8 || first - Math.max(...rest) > 3;
})()).map((q) => `${t.name}/${q.name}: ${q.ask.options.map((o) => o.length)}`)), []);
const drawings = slides.filter((s) => s.drawing !== undefined);
check('drawings and tables on some slides', [drawings.length >= 5, slides.filter((s) => s.text.includes('\n|---')).length >= 5], [true, true]);
for (const s of drawings) {
  const r = JSON.parse(await M.recreatioDrawingCheck(JSON.stringify({ lang: 'en', drawing: s.drawing }), '{}'));
  check(`drawing ${s.at}: nothing overlaps or leaves the frame`, [r.ok, r.devices.flatMap((d) => d.problems.map((p) => p.message))], [true, []]);
}
const lexicon = docs.get('1-lexicon.json');
const entries = new Set(lexicon.entities.map((e) => e.ref.slice(1)));
const used = [...JSON.stringify(towers).matchAll(/lex:([a-z0-9-]+)/g)].map((m) => m[1]);
check('10 terms and 2 thoughts; what the world names is there, and all of it is used', [lexicon.entities.length, [...new Set(used)].filter((u) => !entries.has(u)), [...entries].filter((e) => !used.includes(e))], [12, [], []]);
/* The kinds belong to every Lexicon (`cogita/lexicon/scheme.ts`); here they stand beside the entries only to check them. */
const checked = await M.checkImport('knowledge-base', { ...lexicon, kinds: M.lexiconScheme((key) => key).kinds });
check('the Lexicon can be imported, without a warning', [checked.ok, checked.messages.map((m) => m.text)], [true, []]);
} catch (e) { stopped(e); }
finish('Orbis sample world');
