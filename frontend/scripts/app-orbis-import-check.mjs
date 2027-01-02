/**
 * 2026-12-29 — IMPORT AND EXPORT OF ORBIS (`orbis/import/`, contract: documentation/orbis/FORMAT.md), with the real saving and taking back
 * (`orbis/store/save.ts`) on a service that is only a map in the memory. Nothing real is ever asked.
 *
 *   1  the three examples as one first import; the same again; as text; as a list
 *   2  every partial change, renaming, moving, removing: what is said, what is stored, what stays
 *   3  every error once, with its place; the warnings
 *   4  written for an earlier state
 *   5  a layer on a base: additions, what is refused, a changed base, who builds on what goes
 *   6  the wrong format, both ways
 *   7  export → import changes nothing: own things, additions, a whole world into an empty one
 *   8  taking back: as before, and no number twice
 *   9  a region with 1,000 towers, with the time
 *  10  a document checked by itself (`check_import`), the words in three languages, the description and the guide
 *
 *   node scripts/app-orbis-import-check.mjs
 */
import { readFile } from 'node:fs/promises';
import { useLocale } from './i18n-node.mjs';
import { check, clone, codes, disk, finish, importInto, inside, lines, M, refused, start, stateOf, still, stopped } from './orbis-import-kit.mjs';

const contentOf = async (layers, name) => {
  const s = stateOf(layers), top = layers.at(-1);
  const t = [...s.world.towers.values()].find((x) => x.name === name && x.layer === top.library) ?? [...s.world.towers.values()].find((x) => x.name === name);
  for (const r of top.regions.values()) for (const ref of r.data.packs) if (ref.towers.includes(t.id)) return (await s.file(top.library, ref, 'pack')).towers.find((x) => x.id === t.id);
  return null;
};
const doc = (kind, over, collection = 'motion') => ({ format: `recreatio/orbis-${kind}`, version: 1, part: 'orbis', collection, ...over });
const tower = (over, region, collection) => doc('tower', { ...(region === undefined ? {} : { region }), tower: over }, collection);
const one = (name, group, prompt = 'Which?') => ({ name, groups: [group], ask: { form: 'one', prompt, options: ['yes', 'no', 'perhaps'], correct: 0 }, mistakes: [{ answer: 'no', loses: { [group.replace(/^.*\//, '') === group ? group : group]: 80 } }, { answer: 'perhaps', loses: { [group]: 50 } }] });
const small = (name, over = {}) => ({ name, title: `T ${name}`, slides: [{ name: 's', text: 'x' }], entrances: [{ name: 'e', needs: [] }], groups: [{ name: 'g', title: 'G' }], questions: [one('q', 'g')], ...over });

try {
/* == 1. The first import ================================================================================================ */
const examples = [M.exampleWorld(), M.exampleRegion(), M.exampleTower()];
const empty = start('base', 'motion');
const first = await importInto([empty], examples);
let base = first.layer;
check('the examples: no error; the Lexicon has still to be chosen', [refused(first.p), first.p.warnings.map((w) => [w.code, w.path])], [[], [['shelfOpen', 'world.shelves[0]']]]);
check('the examples: what is said', lines(first.p), [
  'Changed: world motion (“Motion”) · title, audience, viewpoint', 'New: shelf lex', 'New: region mechanics (“Mechanics”)', 'New: region newton (“Newton’s laws”) · in mechanics',
  'New: tower steady-motion (“Steady motion”) · in newton · groups: 2, questions: 2, entrances: 1, slides: 1', 'New: tower friction (“Friction”) · in newton · groups: 1, questions: 1, entrances: 1, slides: 1',
  'New: tower inertia (“Inertia”) · in newton · groups: 2, questions: 3, entrances: 2, slides: 4, bridges: 1'
]);
const w1 = stateOf([base]).world;
const T = (name, w = stateOf([base]).world) => [...w.towers.values()].find((t) => t.name === name);
check('heights, minutes, order', [...w1.towers.values()].map((t) => [t.name, t.height, t.minutes]), [['steady-motion', 0, 5], ['friction', 0, 5], ['inertia', 1, 6]]);
check('every tower has a place in its region', [...w1.towers.values()].every((t) => w1.regions.get(t.region).land.some((c) => (t.x - c.x) ** 2 + (t.y - c.y) ** 2 < c.r ** 2)));
check('no problems, state 1, numbers counted on', [w1.problems, base.world.data.state, base.world.data.next.tower >= 6, base.world.data.next.inner > 20], [[], 1, true, true]);
check('covers through two levels', await (async () => { const s = stateOf([base]); const r = [...base.regions.values()].find((x) => x.data.own.name === 'newton'); const f = await s.file('base', r.data.reach, 'reach'); return Object.values(f.reach).filter((x) => x.length > 0).length; })(), 1);
const again = await M.plan(examples, stateOf([base]));
check('the same again: nothing', [again.empty, again.change, again.changes, again.warnings.map((w) => w.code)], [true, null, [], ['shelfOpen']]);
check('the same as text and as one list', [(await M.plan(examples.map((e) => JSON.stringify(e)), stateOf([base]))).empty, (await M.plan([JSON.stringify(examples)], stateOf([base]))).empty], [true, true]);
check('in any order as one import', (await M.plan([...examples].reverse(), stateOf([empty]))).errors, []);

/* == 2. Changes =========================================================================================================== */
const seenCodes = new Set(), seenWarnings = new Set();
const change = async (name, docs, want, after) => {
  /* The order in which regions are told is that of their entries, whose ids are new in every run. */
  const told = (list) => (name.startsWith('turning') ? [...list].sort() : list);
  const { layer, p } = await importInto([base], docs);
  check(`${name}: said`, told(lines(p)), told(want));
  if (after !== undefined) check(`${name}: stored`, await after(layer, p), true);
  check(`${name}: the same again is empty`, (await M.plan(docs, stateOf([layer], async () => []))).empty);
  return layer;
};
const files = (layer) => new Set([...layer.regions.values()].flatMap((r) => r.data.packs.map((x) => x.file)).concat([...layer.chunks.values()].map((c) => c.data.file)));
await change('a title', [tower({ name: 'inertia', title: 'Inertia!' })], ['Changed: tower inertia (“Inertia!”) · title'], async (l) => T('inertia', stateOf([l]).world).title === 'Inertia!' && (await contentOf([l], 'inertia')).questions.length === 3);
await change('a slide', [tower({ name: 'inertia', slides: [{ name: 'law', text: 'New.' }] })], ['Changed: slide law · in inertia · text'], async (l) => {
  const c = await contentOf([l], 'inertia'), was = await contentOf([base], 'inertia');
  return c.slides[0].text === 'New.' && c.slides[0].n === was.slides[0].n && JSON.stringify(c.entrances) === JSON.stringify(was.entrances);
});
await change('a slide moves into an entrance', [tower({ name: 'inertia', entrances: [{ name: 'from-motion', slides: [{ name: 'no-cause' }, { name: 'law' }] }], slides: [] })], ['Changed: slide law · in inertia · place in the tower'], async (l) => (await contentOf([l], 'inertia')).slides.length === 0);
await change('a question: ask alone', [tower({ name: 'friction', questions: [{ name: 'sledge', ask: { ...M.exampleRegion().towers[1].questions[0].ask, prompt: 'Which way?' } }] })], ['Changed: question sledge · in friction · the question itself'], async (l) => (await contentOf([l], 'friction')).questions[0].mistakes.length === 2);
await change('covers are one value', [tower({ name: 'inertia', questions: [{ name: 'puck', covers: { 'friction/against': 25 } }] })], ['Changed: question puck · in inertia · covers'], async (l) => JSON.stringify((await contentOf([l], 'inertia')).questions[2].covers.map((c) => c[1])) === '[0.25]');
/* The order (FORMAT.md): the named ones share their places, one alone stays, a new one stands behind the one named before it, or at the end. */
const orderOf = async (l) => (await contentOf([l], 'inertia')).questions.map((q) => q.name).join();
check('the questions stand as in the document', await orderOf(base), 'no-force,bus,puck');
await change('a new question at the end', [tower({ name: 'inertia', questions: [one('fresh', 'law')] })], ['New: question fresh · in inertia'], async (l) => await orderOf(l) === 'no-force,bus,puck,fresh');
await change('a new question behind the one named before it', [tower({ name: 'inertia', questions: [{ name: 'no-force' }, one('fresh', 'law'), one('second', 'law')] })], ['New: question fresh · in inertia', 'New: question second · in inertia'], async (l) => await orderOf(l) === 'no-force,fresh,second,bus,puck');
await change('a new question named before a known one stands before it', [tower({ name: 'inertia', questions: [one('fresh', 'law'), { name: 'puck' }] })], ['New: question fresh · in inertia'], async (l) => await orderOf(l) === 'no-force,bus,fresh,puck');
await change('two questions change places, the one between stays', [tower({ name: 'inertia', questions: [{ name: 'puck' }, { name: 'no-force' }] })], ['Changed: tower inertia (“Inertia”) · order of the questions'], async (l) => await orderOf(l) === 'puck,bus,no-force');
const towersOf = (l) => { const w = stateOf([l]).world; return w.regions.get(T('inertia', w).region).towers.map((t) => w.towers.get(t).name).join(); };
await change('two towers change places', [doc('region', { region: { name: 'newton' }, towers: [{ name: 'inertia' }, { name: 'steady-motion' }] })], ['Changed: region newton · order'], (l) => towersOf(l) === 'inertia,friction,steady-motion');
await change('a new tower in the middle', [doc('region', { region: { name: 'newton' }, towers: [{ name: 'steady-motion' }, small('fresh')] })], ['New: tower fresh (“T fresh”) · in newton · groups: 1, questions: 1, entrances: 1, slides: 1'], (l) => towersOf(l) === 'steady-motion,fresh,friction,inertia');
{
  const world = (...names) => [doc('world', { regions: names.map((n) => (n === n.toUpperCase() ? { name: n.toLowerCase(), title: n, in: 'mechanics' } : { name: n })) })];
  const kids = (l) => { const w = stateOf([l]).world; return w.regions.get([...w.regions.values()].find((r) => r.name === 'mechanics').id).regions.map((r) => w.regions.get(r).name).join(); };
  let l = (await importInto([base], world('A', 'B', 'C'))).layer;
  const after = [];
  for (const names of [['b'], ['c', 'a'], ['newton', 'D'], ['E'], ['F', 'c']]) { const p = await M.plan(world(...names), stateOf([l], async () => [])); if (!p.empty) l = (await importInto([l], world(...names))).layer; after.push(kids(l), (await M.plan(world(...names), stateOf([l], async () => []))).empty); }
  check('the order of regions, step by step', [after], [['newton,a,b,c', true, 'newton,c,b,a', true, 'newton,d,c,b,a', true, 'newton,d,c,b,a,e', true, 'newton,d,f,c,b,a,e', true]]);
}
await change('needs', [tower({ name: 'friction', entrances: [{ name: 'start', needs: ['steady-motion'] }] })], ['Changed: entrance start · in friction · what is needed'], async (l) => T('friction', stateOf([l]).world).height === 1 && T('inertia', stateOf([l]).world).height === 1);
await change('a second entrance clears a title', [tower({ name: 'inertia', entrances: [{ name: 'from-motion', title: null }] })], ['Changed: entrance from-motion · in inertia · title']);
await change('rests, minutes', [tower({ name: 'friction', minutes: 6, rests: [{ on: 'lex:friction' }] })], ['Changed: tower friction (“Friction”) · minutes, what it rests on']);
await change('the world', [doc('world', { world: { viewpoint: 'Other.', shelves: [{ name: 'bib', part: 'bibliotheca', library: 'b' }] } })], ['Changed: world motion (“Motion”) · viewpoint', 'New: shelf bib'], async (l) => l.world.data.shelves.length === 2 && l.world.data.title === 'Motion');
{
  const at = (l) => l.world.data.spacing, told = ['Changed: world motion (“Motion”) · repetition intervals'];
  const l = await change('the repetition intervals', [doc('world', { world: { spacing: { first: 1440, growth: 5, locked: true } } })], told, async (x) => JSON.stringify(at(x)) === JSON.stringify({ first: 86400000, growth: 5, locked: true }));
  const taken = M.exportWorld(stateOf([l]));
  check('… written out as they were read, and that changes nothing', [taken.world.spacing, (await M.plan([JSON.stringify(taken)], stateOf([l], async () => []))).empty], [{ first: 1440, growth: 5, locked: true }, true]);
  check('… not named they stay; "locked" left out stays too', [at((await importInto([l], [doc('world', { world: { viewpoint: 'O.' } })])).layer), at((await importInto([l], [doc('world', { world: { spacing: { first: 1.5, growth: 2 } } })])).layer)], [at(l), { first: 90000, growth: 2, locked: true }]);
  check('… null takes them away', [at((await importInto([l], [doc('world', { world: { spacing: null } })])).layer)], [null]);
  const bad = await M.plan([doc('world', { world: { spacing: { first: 0.5, growth: 0, locked: 'yes' } } }), doc('world', { world: { spacing: { growth: 3 } } })], stateOf([base], async () => []));
  check('… out of bounds: refused with the bounds', bad.errors.map((e) => [e.code, e.path, e.values?.want]), [['wrongType', 'world.spacing.first', 'interval'], ['wrongType', 'world.spacing.growth', 'growth'], ['wrongType', 'world.spacing.locked', 'yesNo'], ['missing', 'world.spacing.first', null]]);
}
{
  const at = (l) => l.world.data.cityLevel ?? null, told = ['Changed: world motion (“Motion”) · city level'];
  const l = await change('the city level', [doc('world', { world: { cityLevel: 2 } })], told, async (x) => at(x) === 2);
  const taken = M.exportWorld(stateOf([l]));
  check('… written out as it was read, and that changes nothing', [taken.world.cityLevel, (await M.plan([JSON.stringify(taken)], stateOf([l], async () => []))).empty], [2, true]);
  check('… not named it stays, another one replaces it', [at((await importInto([l], [doc('world', { world: { viewpoint: 'O.' } })])).layer), at((await importInto([l], [doc('world', { world: { cityLevel: 1 } })])).layer)], [2, 1]);
  check('… null takes it away, and then nothing is written out', [at((await importInto([l], [doc('world', { world: { cityLevel: null } })])).layer), 'cityLevel' in M.exportWorld(stateOf([base])).world], [null, false]);
  const bad = await M.plan([0, 2.5, 'two', 10].map((cityLevel) => doc('world', { world: { cityLevel } })), stateOf([base], async () => []));
  check('… not a whole number from 1 to 9: refused', bad.errors.map((e) => [e.code, e.path, e.values?.want]), Array(4).fill(['wrongType', 'world.cityLevel', 'level']));
}
await change('several languages', [tower({ name: 'friction', title: { en: 'Friction', de: 'Reibung' } })], ['Changed: tower friction (“Friction”) · title']);
{
  const n = T('friction').id;
  const l = await change('renaming a tower', [tower({ name: 'rubbing', was: 'friction' })], ['Renamed: tower rubbing (“Friction”) · before “friction”'], async (x) => T('rubbing', stateOf([x]).world).id === n);
  check('renaming: references follow', (await M.exportTower(stateOf([l]), T('inertia').id)).tower.entrances[1].needs, ['rubbing']);
}
await change('renaming a group, a question, a region', [doc('region', { region: { name: 'forces', was: 'newton' }, towers: [{ name: 'inertia', groups: [{ name: 'rule', was: 'law' }], questions: [{ name: 'probe', was: 'no-force' }] }] })],
  ['Renamed: region forces (“Newton’s laws”) · before “newton”', 'Renamed: group rule (“States the law of inertia”) · in inertia · before “law”', 'Renamed: question probe · in inertia · before “no-force”'], async (l) => {
    const now = await contentOf([l], 'inertia'), was = await contentOf([base], 'inertia');
    return now.groups[0].n === was.groups[0].n && JSON.stringify(now.questions[0].direct) === JSON.stringify(was.questions[0].direct);
  });
await change('a name that becomes free is taken by another', [doc('region', { region: { name: 'newton' }, towers: [{ name: 'steady-motion', was: 'friction' }, { name: 'even-motion', was: 'steady-motion' }] })],
  ['Renamed: tower steady-motion (“Friction”) · before “friction”', 'Renamed: tower even-motion (“Steady motion”) · before “steady-motion”', 'Changed: region newton · order'], async (l) => T('steady-motion', stateOf([l]).world).id === T('friction').id);
await change('moving a tower into a new region', [doc('world', { regions: [{ name: 'daily', title: 'Daily life', in: 'mechanics' }] }), tower({ name: 'friction' }, 'daily')],
  ['New: region daily (“Daily life”) · in mechanics', 'Moved: tower friction (“Friction”) · in daily · before in newton'], async (l) => { const w = stateOf([l]).world; const t = T('friction', w); return w.regions.get(t.region).name === 'daily' && t.id === T('friction').id && (await contentOf([l], 'friction')).questions.length === 1 && w.problems.length === 0; });
await change('moving a region', [doc('world', { regions: [{ name: 'newton', in: null }] })], ['Moved: region newton (“Newton’s laws”) · in the world itself · before in mechanics'], async (l) => { const w = stateOf([l]).world; return w.top.length === 2 && w.problems.length === 0; });
for (let i = 0; i < 4; i += 1) await change(`turning two regions inside out (${i + 1})`, [doc('world', { regions: [{ name: 'newton', in: null }, { name: 'mechanics', in: 'newton' }] })], ['Moved: region mechanics (“Mechanics”) · in newton · before in the world itself', 'Moved: region newton (“Newton’s laws”) · in the world itself · before in mechanics'], async (l) => { const w = stateOf([l]).world; return w.top.length === 1 && w.regions.get(w.top[0]).name === 'newton' && w.problems.length === 0; });
await change('removing questions and a bridge', [tower({ name: 'inertia', remove: { questions: ['puck'], bridges: ['to-friction'], slides: ['no-cause'] } })], ['Deleted: slide no-cause · in inertia', 'Deleted: slide why-it-stops · in inertia', 'Deleted: question puck · in inertia', 'Deleted: bridge to-friction · in inertia']);
{
  const l = await change('removing a tower with all that needs it changed', [doc('region', { region: { name: 'newton' }, remove: { towers: ['friction'] }, towers: [{ name: 'inertia', remove: { entrances: ['from-friction'], bridges: ['to-friction'] }, questions: [{ name: 'puck', covers: {} }] }] })],
    ['Deleted: slide less-and-less · in inertia', 'Deleted: slide why-it-stops · in inertia', 'Deleted: entrance from-friction (“From friction”) · in inertia', 'Changed: question puck · in inertia · removes: covers (steady-motion/speed, friction/against)', 'Deleted: bridge to-friction · in inertia',
      'Deleted: tower friction (“Friction”) · in newton · groups: 1, questions: 1, entrances: 1, slides: 1']);
  check('removing a tower: nothing of it stays', [T('friction', stateOf([l]).world), JSON.stringify(inside(l)).includes('friction'), stateOf([l]).world.problems], [undefined, false, []]);
}
{
  const l = (await importInto([base], [doc('world', { regions: [{ name: 'spare', title: 'Spare' }] }), doc('region', { region: { name: 'spare' }, towers: [small('x')] })])).layer;
  const p = await M.plan([doc('world', { remove: { regions: ['spare'], shelves: ['lex'] } })], stateOf([l], async () => []));
  seenWarnings.add('regionWithAll');
  check('removing a region takes all in it, and says so', [codes(p.errors), codes(p.warnings), lines(p)], [[], ['regionWithAll'], ['Deleted: region spare (“Spare”) · towers: 1, questions: 1', 'Deleted: shelf lex', 'Deleted: tower x (“T x”) · in spare · groups: 1, questions: 1, entrances: 1, slides: 1']]);
}
{
  const before = files(base);
  const { layer } = await importInto([base], [tower({ name: 'inertia', slides: [{ name: 'law', text: 'Only the pack.' }] })]);
  check('only the changed files are new', [...files(layer)].filter((f) => !before.has(f)).length, 1);
}

/* == 3. Errors and warnings =============================================================================================== */
const errors = async (code, docs, path, layers = [base], more) => {
  const p = await M.plan(docs, stateOf(layers, async () => []));
  for (const c of codes(p.errors)) seenCodes.add(c);
  const hit = p.errors.find((e) => e.code === code);
  check(`error ${code} at ${path || 'the document'}`, [codes(p.errors), hit?.path, p.change, hit !== undefined && !/orbisImport|\{\w+\}/.test(M.findingLine(hit))], [more ?? [code], path, null, true]);
  return p;
};
const inertia = (over) => tower({ name: 'inertia', ...over });
const q = (over) => inertia({ questions: [{ name: 'puck', ...over }] });
await errors('empty', ['  '], '');
await errors('notJson', ['{ "format": '], '');
await errors('notObject', ['7'], '');
await errors('noFormat', [{ version: 1 }], '');
await errors('unknownFormat', [{ format: 'recreatio/orbis-castle' }], '');
await errors('newerVersion', [{ ...doc('world', {}), version: 9 }], '');
await errors('otherPart', [{ ...doc('world', {}), part: 'lexicon' }], '');
await errors('otherWorld', [tower({ name: 'inertia' }, undefined, 'optics')], 'collection');
await errors('wrongType', [inertia({ minutes: 'five' })], 'tower.minutes');
await errors('missing', [q({ name: undefined })], 'tower.questions[0].name');
await errors('missing', [tower(small('fresh'))], 'region');
await errors('missing', [tower({ ...small('fresh'), title: undefined }, 'newton')], 'tower.title');
await errors('badName', [inertia({ groups: [{ name: 'The Law!', title: 'x' }] })], 'tower.groups[0].name');
for (const key of ['height', 'position', 'reach']) await errors('computed', [inertia({ [key]: 1 })], `tower.${key}`);
for (const key of ['covers', 'needs', 'about', 'explain']) await errors('askElsewhere', [q({ ask: { ...M.exampleTower().tower.questions[2].ask, [key]: {} } })], `tower.questions[0].ask.${key}`);
await errors('twice', [inertia({ groups: [{ name: 'law' }, { name: 'law' }] })], 'tower.groups[1]');
await errors('twice', [inertia({}), inertia({})], 'tower');
await errors('bothWays', [inertia({ questions: [{ name: 'puck' }], remove: { questions: ['puck'] } })], 'tower.questions[0]');
await errors('renameTaken', [tower({ name: 'friction', was: 'inertia' })], 'tower.name');
await errors('renameTaken', [doc('region', { region: { name: 'newton' }, towers: [{ name: 'friction', was: 'steady-motion' }, { name: 'steady-motion', was: 'friction' }] })], 'towers[0].name', [base], ['renameTaken', 'renameTaken']);
await errors('twice', [tower(small('fresh'), 'newton'), tower(small('fresh'), 'newton')], 'tower');
await errors('handleTaken', [doc('world', { world: { shelves: [{ name: 'motion', part: 'lexicon', library: 'x' }] } })], 'world.shelves[0].name');
await errors('missingRegion', [tower(small('fresh'), 'nowhere')], 'region');
await errors('missingTower', [inertia({ entrances: [{ name: 'from-motion', needs: ['stedy-motion'] }] })], 'tower.entrances[0].needs[0]');
await errors('missingGroup', [q({ covers: { 'friction/agianst': 50 } })], 'tower.questions[0].covers["friction/agianst"]');
await errors('unknownHandle', [inertia({ entrances: [{ name: 'from-motion', needs: ['optics:light'] }] })], 'tower.entrances[0].needs[0]');
{
  /* The shelf's collection: chosen once, no document with the placeholder or without one takes it away. */
  const shelf = (more) => doc('world', { world: { shelves: [{ name: 'lex', part: 'lexicon', ...more }] } });
  const { layer, p } = await importInto([base], [shelf({ library: 'physics-lexicon' })]);
  check('a shelf gets its collection', [lines(p), p.warnings, layer.world.data.shelves], [['Changed: shelf lex · library'], [], [{ name: 'lex', library: 'physics-lexicon', part: 'lexicon' }]]);
  for (const [name, more] of [['the placeholder', { library: M.exampleWorld().world.shelves[0].library }], ['no collection', {}], ['an empty one', { library: '' }]]) {
    const one = await M.plan([shelf(more)], stateOf([layer]));
    check(`… ${name} in a document keeps it`, [one.empty, codes(one.errors), codes(one.warnings)], [true, [], []]);
  }
  check('… and the export brings it back', (await M.plan([M.exportWorld(stateOf([layer]))], stateOf([layer]))).empty, true);

  /* Read by everybody: nothing in it may lead to what is not (D70). */
  const seen = (open, layers = [base]) => ({ ...stateOf(layers, async () => []), readByAll: (id) => open[id] });
  const at = async (docs, state) => { const one = await M.plan(docs, state); for (const c of codes(one.errors)) seenCodes.add(c); return [one.errors.map((e) => [e.code, e.path]), one.change === null]; };
  const chosen = [shelf({ library: 'closed' }), tower({ name: 'friction', minutes: 5, rests: [{ on: 'lex:friction' }] })];
  check('public world, hidden shelf: refused once, at its place', await at(chosen, seen({ base: true, closed: false })), [[['hiddenShelf', 'world.shelves[0].library']], true]);
  check('… public, unknown, or the world itself not public: as ever', [await at(chosen, seen({ base: true, closed: true })), await at(chosen, seen({ base: true })), await at(chosen, seen({ base: false, closed: false }))], [[[], false], [[], false], [[], false]]);
  const kept = (await importInto([base], [shelf({ library: 'closed' })])).layer;
  check('a new reference into a shelf that is hidden: at the reference', await at([tower({ name: 'friction', rests: [{ on: 'lex:friction' }], slides: [{ name: 'what', text: 'See [[this|lex:friction]].' }] })], seen({ base: true, closed: false }, [kept])),
    [[['hiddenReference', 'tower.slides[0].text'], ['hiddenReference', 'tower.rests[0].on']], true]);
  check('… what does not touch it goes on', await at([tower({ name: 'friction', minutes: 7 })], seen({ base: true, closed: false }, [kept])), [[], false]);
  const above = start('above', 'above', { library: 'base', state: base.world.data.state });
  const own = [{ ...doc('world', { world: { title: 'Above' } }), collection: 'above' }];
  check('a public world on a hidden base: refused; on a public one: not', [await at(own, seen({ above: true, base: false }, [base, above])), await at(own, seen({ above: true, base: true }, [base, above]))], [[[['hiddenBase', '']], true], [[], false]]);
}
await errors('noShelf', [inertia({ rests: [{ on: 'bib:newton' }] })], 'tower.rests[0].on');
await errors('groupTwice', [q({ groups: ['law', 'law'] })], 'tower.questions[0].groups[1]');
await errors('noEntrance', [inertia({ remove: { entrances: ['from-motion', 'from-friction'] } })], 'tower.entrances');
await errors('entranceEmpty', [inertia({ remove: { slides: ['law', 'no-cause'] } })], 'tower');
await errors('noGroup', [tower({ ...small('fresh'), groups: [], questions: [] }, 'newton')], 'tower.groups');
await errors('noGroups', [q({ groups: [] })], 'tower.questions[0].groups');
await errors('share', [q({ covers: { 'friction/against': 0.6 } })], 'tower.questions[0].covers["friction/against"]');
await errors('share', [q({ covers: { 'friction/against': 101 } })], 'tower.questions[0].covers["friction/against"]');
await errors('loss', [q({ mistakes: [{ answer: 'more than 18 m', loses: { law: -5 } }] })], 'tower.questions[0].mistakes[0].loses["law"]');
await errors('coverOwn', [q({ covers: { law: 50 } })], 'tower.questions[0].covers["law"]');
await errors('question', [q({ ask: { form: 'guess', prompt: 'x' } })], 'tower.questions[0].ask');
await errors('mistake', [q({ mistakes: [{ answer: 'twenty', loses: { law: 50 } }] })], 'tower.questions[0].mistakes[0].answer');
await errors('mistakeStale', [q({ ask: { form: 'one', prompt: 'x', options: ['less than 18 m', 'exactly 18 m', 'much more', 'no metre at all'], correct: 0 } })], 'tower.questions[0].ask');
await errors('mistakeTwice', [q({ mistakes: [{ answer: 1, loses: { law: 50 } }, { answer: 'exactly 18 m', loses: { law: 20 } }] })], 'tower.questions[0].mistakes[1].answer');
await errors('lossNotDirect', [q({ mistakes: [{ answer: 1, loses: { 'friction/against': 50 } }] })], 'tower.questions[0].mistakes[0].loses["friction/against"]');
await errors('needCircle', [tower({ name: 'steady-motion', entrances: [{ name: 'start', needs: ['inertia'] }] }), tower({ name: 'friction', entrances: [{ name: 'start', needs: ['inertia'] }] })], 'tower.entrances[0]');
await errors('coverCircle', [tower({ name: 'friction', questions: [{ name: 'sledge', covers: { 'steady-motion/speed': 50 } }] }), tower({ name: 'steady-motion', questions: [{ name: 'bike', covers: { 'friction/against': 50 } }] })], 'tower.questions[0]');
await errors('regionCircle', [doc('world', { regions: [{ name: 'mechanics', in: 'newton' }] })], 'regions[0].in');
await errors('noOwnQuestion', [inertia({ groups: [{ name: 'law' }, { name: 'everyday' }, { name: 'third', title: 'Third' }] })], 'tower.groups[2]');
await errors('strayQuestion', [tower({ name: 'friction', questions: [one('odd', 'steady-motion/speed')] })], 'tower.questions[0]');
await errors('stillUsed', [doc('region', { region: { name: 'newton' }, remove: { towers: ['friction'] } })], 'remove.towers[0]');
await errors('stillUsed', [tower({ name: 'friction', groups: [{ name: 'other', title: 'O' }], questions: [one('o', 'other')], remove: { groups: ['against'], questions: ['sledge'] } })], 'tower.remove.groups[0]');
{ /* A region that goes, and a tower outside it that needs one of its towers. */
  const l = (await importInto([base], [doc('world', { regions: [{ name: 'spare', title: 'Spare' }] }), doc('region', { region: { name: 'spare' }, towers: [small('x')] }), tower({ name: 'friction', entrances: [{ name: 'by-x', needs: ['x'], slides: [{ name: 'by-x-s', text: 'x' }] }] })])).layer;
  const p = await M.plan([doc('world', { remove: { regions: ['spare'] } })], stateOf([l], async () => []));
  check('a region of which a tower is needed outside cannot go: the same error as for the tower', [p.errors.map((e) => [e.code, e.path, e.values.name, e.values.by]), p.change], [[['stillUsed', 'remove.regions[0]', 'x', 'friction (by-x)']], null]);
  const free = await M.plan([doc('world', { remove: { regions: ['spare'] } }), tower({ name: 'friction', entrances: [{ name: 'by-x', needs: [] }] })], stateOf([l], async () => []));
  check('… with the place changed in the same import it can; what is emptied says "removes"', [codes(free.errors), lines(free).slice(0, 2)], [[], ['Deleted: region spare (“Spare”) · towers: 1, questions: 1', 'Changed: entrance by-x · in friction · removes: what is needed (x)']]);
}
await errors('removeElsewhere', [doc('region', { region: { name: 'mechanics' }, remove: { towers: ['friction'] } })], 'remove.towers[0]');
{
  const p = await M.plan([inertia({ minutes: 'x', height: 3, entrances: [{ name: 'from-motion', needs: ['a', 'b'] }] }), tower({ name: 'friction', rests: [{ on: 'nothing' }] })], stateOf([base]));
  check('all errors at once, over several documents', p.errors.map((e) => [e.document, e.code]).sort(), [[0, 'computed'], [0, 'missingTower'], [0, 'missingTower'], [0, 'wrongType'], [1, 'noShelf']]);
}
const warns = async (code, docs, path, layers = [base], others = async () => []) => {
  const p = await M.plan(docs, stateOf(layers, others === null ? undefined : others));
  const hit = p.warnings.find((w) => w.code === code);
  for (const c of codes(p.warnings)) seenWarnings.add(c);
  check(`warning ${code} at ${path || 'the document'}`, [codes(p.errors), hit?.path, hit !== undefined && !/orbisImport|\{\w+\}/.test(M.findingLine(hit))], [[], path, true]);
  return p;
};
await warns('unknownField', [inertia({ entrence: [] })], 'tower.entrence');
await warns('noCollection', [{ ...inertia({}), collection: undefined }], 'collection');
await warns('repaired', ['{ "format": "recreatio/orbis-tower", "version": 1, "collection": "motion", "tower": { "name": "inertia", "title": "$\\alpha$" } }'], '');
await warns('wasMissing', [tower({ ...small('fresh'), was: 'never' }, 'newton')], 'tower.was');
await warns('minutes', [inertia({ minutes: 4 })], 'tower.minutes');
{
  const p = await M.plan([doc('region', { region: { name: 'newton' }, towers: [{ name: 'friction', minutes: 11 }, { name: 'steady-motion', minutes: 10 }, { name: 'inertia', minutes: 2 }] })], stateOf([base]));
  check('minutes: once for a document, with a list (rule 14: 5 to 10)', p.warnings.map((w) => [w.code, w.path, w.values.list]), [['minutes', 'towers', 'friction (11), inertia (2)']]);
}
await warns('nothingToRemove', [inertia({ remove: { slides: ['never'] } })], 'tower.remove.slides[0]');
await warns('lossDropped', [q({ groups: ['law'] })], 'tower.questions[0].groups');
await warns('shelfUnknown', [inertia({ slides: [{ name: 'law', text: 'See [[this|bib:entry]] and [[a page|https://example.org]].' }] })], 'tower.slides[0].text');
await warns('pictureMissing', [inertia({ slides: [{ name: 'law', image: { alt: 'A puck' } }] })], 'tower.slides[0].image');
await warns('soundWaits', [inertia({ slides: [{ name: 'law', audio: 'media/law.mp3' }] })], 'tower.slides[0].audio.package');
await warns('onlyByEar', [inertia({ questions: [{ name: 'bus', audio: 'media/a.mp3' }, { name: 'puck', audio: { package: 'media/b.mp3' } }] })], 'tower.questions[0]');
const options = (list, over = {}) => q({ ask: { form: 'one', prompt: 'x', options: list, correct: 0 }, mistakes: [], ...over });
await warns('optionLengths', [options(['short', 'a very much longer option than that one'])], 'tower.questions[0]');
await warns('rightLongest', [options(['the longest one', 'short', 'brief'])], 'tower.questions[0]');
await warns('noMistake', [options(['one', 'two', 'six'])], 'tower.questions[0]');
await warns('easyGuess', [options(['one', 'two'])], 'tower.questions[0]');
await warns('usedAboveUnknown', [inertia({ remove: { bridges: ['to-friction'] }, groups: [{ name: 'x', title: 'X' }], questions: [one('x', 'x')] }), tower({ name: 'friction', groups: [{ name: 'new', title: 'N' }], questions: [one('n', 'new')], remove: { groups: ['against'], questions: ['sledge'] } }), ].slice(1).concat(q({ covers: {} })), 'tower.remove.groups[0]', [base], null);
{
  const many = [...Array(4)].map((_, i) => small(`m${i}`));
  await warns('manyTowers', [doc('region', { region: { name: 'newton' }, towers: many.map((t, i) => (i === 0 ? { ...t, questions: [...t.questions, { ...one('all', 'g'), groups: ['g', 'm1/g', 'm2/g', 'm3/g'] }] } : t)) })], 'towers[0].questions[1]');
}

/* == 4. Written for an earlier state ====================================================================================== */
{
  const two = (await importInto([base], [tower({ name: 'friction', title: 'Friction 2' })])).layer;
  const three = (await importInto([two], [tower({ name: 'inertia', slides: [{ name: 'law', text: 'Changed.' }] }), doc('world', { regions: [{ name: 'more', title: 'More' }] })])).layer;
  const p = await M.plan([{ ...tower({ name: 'friction', minutes: 9 }), state: 1 }], stateOf([three]));
  check('since then: named, and the tower changed here twice', p.warnings.map((w) => [w.code, w.path, w.values.list ?? w.values.name]), [['changedSince', 'state', 'more, inertia, friction'], ['changedHere', 'tower', 'friction']]);
  check('since then: it still can be saved', p.change !== null);
  check('since then: only the last step', [...(await M.plan([{ ...tower({ name: 'friction', minutes: 9 }), state: 2 }], stateOf([three]))).since.get(0).towers.values()], ['inertia']);
  check('present state: nothing is said', (await M.plan([{ ...tower({ name: 'friction', minutes: 9 }), state: 3 }], stateOf([three]))).warnings, []);
  await warns('stateAhead', [{ ...tower({ name: 'friction', minutes: 9 }), state: 77 }], 'state', [three]);
  let l = three;
  for (let i = 0; i < 3; i += 1) l = (await importInto([l], [tower({ name: 'steady-motion', minutes: 10 + i })])).layer;
  await warns('changedSincePartly', [{ ...tower({ name: 'friction', minutes: 9 }), state: 1 }], 'state', [l]);
  for (const c of ['changedSince', 'changedHere']) seenWarnings.add(c);
}

/* == 5. A layer on a base ================================================================================================= */
const sea0 = start('sea', 'motion-at-sea', { library: 'base', state: 1 });
const S = (layers = [base, sea]) => stateOf(layers, async () => []);
const at = await importInto([base, sea0], [M.exampleAddition()]);
let sea = at.layer;
check('additions: said', [lines(at.p), codes(at.p.warnings)], [['New: tower drifting (“Drifting ships”) · in newton · groups: 1, questions: 1, entrances: 1, slides: 1', 'New: slide the-tanker · in inertia', 'New: entrance from-ships (“From drifting ships”) · in inertia'], []]);
{
  const w = S().world;
  check('additions: three ways in, the base as it was', [T('inertia', w).entrances.length, T('inertia').entrances.length, w.problems, w.regions.get(T('inertia').region).towers.length], [3, 2, [], 4]);
  check('additions: stored under the base region', [...sea.regions.values()].map((r) => [r.data.own, r.data.over.region, r.data.towers]), [[null, T('inertia').region, 2]].map(([a, ...r]) => [undefined, ...r]));
  check('additions: again is empty', (await M.plan([M.exampleAddition()], S())).empty);
}
const more = (over) => tower({ name: 'motion:inertia', ...over }, undefined, 'motion-at-sea');
{
  const { layer, p } = await importInto([base, sea], [more({ groups: [{ name: 'ships', title: 'At sea' }], questions: [one('s', 'ships'), { ...one('both', 'ships'), covers: { law: 30, 'motion:steady-motion/speed': 20 } }], slides: [{ name: 'sea', text: 'x' }], rests: [{ on: 'lex:inertia' }], bridges: [{ name: 'to-drifting', to: 'drifting' }] })]);
  check('groups, questions, slides, bridge, rests on a base tower', [p.changes.length, T('inertia', S([base, layer]).world).groups.length, S([base, layer]).world.problems], [6, 3, []]);
  const out = await M.exportRegion(S([base, layer]), T('inertia').region);
  check('export of additions: only what is added, short names where clear', [out.region, out.towers.map((t) => [t.name, Object.keys(t)]), out.towers[1].questions[1].covers, out.towers[1].entrances[0].needs],
    [{ name: 'motion:newton' }, [['drifting', ['name', 'title', 'minutes', 'entrances', 'groups', 'questions']], ['motion:inertia', ['name', 'slides', 'entrances', 'groups', 'questions', 'bridges', 'rests']]], { law: 30, 'steady-motion/speed': 20 }, ['drifting']]);
  check('export of additions → import: nothing', (await M.plan([JSON.stringify(out)], S([base, layer]))).empty);
  const gone = await importInto([base, layer], [more({ remove: { groups: ['ships'], questions: ['s', 'both'], slides: ['sea'], entrances: ['from-ships'], bridges: ['to-drifting'] }, rests: [] })]);
  check('all additions to a tower taken away: no row and no pack of it stays', [[...gone.layer.skeleton.values()].flat().length, [...gone.layer.regions.values()][0].data.packs[0].towers.length, S([base, gone.layer]).world.problems], [1, 1, []]);
}
await errors('baseFixed', [more({ title: 'Mine' })], 'tower.title', [base, sea]);
await errors('baseFixed', [doc('region', { region: { name: 'motion:newton', question: 'Mine?' } }, 'motion-at-sea')], 'region.question', [base, sea]);
await errors('baseItem', [more({ questions: [{ name: 'puck' }] })], 'tower.questions[0]', [base, sea]);
await errors('baseItem', [more({ groups: [{ name: 'law', title: 'x' }] })], 'tower.groups[0]', [base, sea]);
await errors('baseRemove', [more({ remove: { slides: ['law'] } })], 'tower.remove.slides[0]', [base, sea]);
await errors('baseRemove', [doc('region', { region: { name: 'motion:newton' }, remove: { towers: ['motion:friction'] } }, 'motion-at-sea')], 'remove.towers[0]', [base, sea]);
await errors('baseRegion', [tower({ name: 'motion:inertia', slides: [{ name: 'z', text: 'z' }] }, 'motion:mechanics', 'motion-at-sea')], 'tower', [base, sea]);
await errors('belongsToBase', [tower({ name: 'inertia' })], 'collection', [base, sea]);
await errors('baseMissing', [more({ slides: [{ name: 'z', text: 'z' }] })], '', [sea]);
await errors('needCircle', [tower({ name: 'drifting', entrances: [{ name: 'start', needs: ['x'] }] }, undefined, 'motion-at-sea'), tower(small('x', { entrances: [{ name: 'e', needs: ['drifting'] }] }), 'motion:newton', 'motion-at-sea')], 'tower.entrances[0]', [base, sea]);
await warns('nameBelow', [tower(small('friction'), 'motion:newton', 'motion-at-sea')], 'tower.name', [base, sea]);
{
  const p = await M.plan([doc('region', { region: { name: 'motion:newton' }, towers: [{ name: 'friction', ...small('friction') }, { name: 'motion:friction', slides: [{ name: 'k', text: 'k' }] }] }, 'motion-at-sea')], S());
  check('an own tower beside one of the base with the same name', [codes(p.errors), p.changes.map((c) => c.name)], [[], ['friction', 'k']]);
}
{ /* The base changes below. */
  const p = await M.plan([doc('region', { region: { name: 'newton' }, remove: { towers: ['inertia'] } })], stateOf([base], async () => [sea]));
  for (const c of codes(p.warnings)) seenWarnings.add(c);
  check('what another world builds on is named, and it can go all the same', [codes(p.errors), p.warnings.map((w) => [w.code, w.path, w.values.count]), p.above.map((b) => [b.layer, b.kind]), p.change !== null], [[], [['usedAbove', 'remove.towers[0]', 1]], [['sea', 'addition']], true]);
  const base2 = (await importInto([base], [tower({ name: 'steady-motion', slides: [{ name: 'what', text: 'Anew.' }] })])).layer;
  const state = S([base2, sea]);
  check('a changed base is a problem of the layer', state.world.problems.map((x) => x.code), ['base-changed']);
  const c = await M.confirmBase(state);
  check('confirmBase: a small change of its own', [c.errors, c.empty, c.change.write.map((x) => x.kind), c.change.files.size], [[], false, ['orbis-world'], 0]);
  const saved = await M.commit(sea, c.change);
  check('confirmBase: settled, and state counted up', [S([base2, saved.layer]).world.problems, saved.layer.world.data.state, saved.layer.world.data.base], [[], 2, { library: 'base', state: 2, on: { base: 2 } }]);
  check('confirmBase again: nothing to do', (await M.confirmBase(S([base2, saved.layer]))).empty);
  await warns('baseChanged', [tower({ name: 'drifting', minutes: 8 }, undefined, 'motion-at-sea')], '', [base2, sea]);
  const { layer } = await importInto([base2, sea], [tower({ name: 'drifting', minutes: 8 }, undefined, 'motion-at-sea')]);
  check('an import settles it as well', S([base2, layer]).world.problems, []);
  const base3 = (await importInto([base], [tower({ name: 'inertia', entrances: [{ name: 'free', needs: [], slides: [] }] })])).layer;
  const low = await M.commit(sea, (await M.confirmBase(S([base3, sea]))).change);
  check('confirmBase computes heights anew', T('inertia', S([base3, low.layer]).world).height, 0);
  const base4 = (await importInto([base], [doc('region', { region: { name: 'newton' }, remove: { towers: ['inertia'] } })], async () => [])).layer;
  await warns('oldProblems', [tower({ name: 'drifting', minutes: 8 }, undefined, 'motion-at-sea')], '', [base4, sea]);
  const far = (await importInto([base, sea], [tower(small('far', { entrances: [{ name: 'a', needs: [] }, { name: 'b', needs: ['inertia', 'drifting'] }], questions: [one('q', 'g'), { ...one('r', 'g'), covers: { 'inertia/law': 40 } }], bridges: [{ name: 'back', to: 'inertia' }] }), 'motion:newton', 'motion-at-sea')])).layer;
  const now = S([base4, far]), gone = await M.exportTower(now, T('far', now.world).id);
  check('what the base took away stays in the export as gone', [gone.tower.entrances[1].needs, Object.keys(gone.tower.questions[1].covers), gone.tower.bridges[0].to].flat().map((x) => /^gone:base:/.test(x)), [true, false, true, true]);
  await warns('goneKept', [{ ...gone, tower: { ...gone.tower, minutes: 7 } }], 'tower.entrances[1].needs[0]', [base4, far]);
  const kept = await M.plan([gone], now);
  check('… and as it is it changes nothing', [codes(kept.errors), kept.changes], [[], []]);
}

/* == 6. The wrong format ================================================================================================== */
for (const [format, place] of [['recreatio.cogita.course', 'knowledge world'], ['recreatio/library', 'Library'], ['recreatio/scriptorium', 'Scriptorium'], ['recreatio/page', 'another part']]) {
  const p = await M.plan([{ format }], stateOf([base]));
  for (const c of codes(p.errors)) seenCodes.add(c);
  check(`${format} is told where it belongs`, [codes(p.errors), M.findingLine(p.errors[0]).includes(place)], [['earlierFormat'], true]);
}
for (const id of ['knowledge-base', 'library', 'page', 'scriptorium']) {
  const r = await M.checkImport(id, M.exampleTower());
  check(`${id} sends an Orbis document to Orbis`, [r.ok, r.messages.length, r.messages[0]?.text.includes('Orbis')], [false, 1, true]);
}

/* == 7. Export ============================================================================================================ */
{
  const s = stateOf([base]);
  const all = [M.exportWorld(s), ...await Promise.all(M.exportedRegions(s).map((r) => M.exportRegion(s, r)))];
  check('export → import: nothing', [(await M.plan(all, s)).empty, (await M.plan([JSON.stringify(all, null, 2)], s)).empty], [true, true]);
  check('export of one tower → import: nothing', (await M.plan([await M.exportTower(s, T('inertia').id)], s)).empty);
  const strip = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'state' ? undefined : v)));
  const inertiaOut = strip(await M.exportTower(s, T('inertia').id));
  check('the exported tower is the one written', inertiaOut, strip({ ...M.exampleTower() }));
  const { layer } = await importInto([start('other', 'motion')], all.map(strip));
  const s2 = stateOf([layer]);
  check('a whole world into an empty one, and out again', strip([M.exportWorld(s2), ...await Promise.all(M.exportedRegions(s2).map((r) => M.exportRegion(s2, r)))]), strip(all));
  check('no computed value, no number in the export', /"(height|x|y|n|reach|land|chunk|file|hash)":/.test(JSON.stringify(all)), false);
}

/* == 7b. Many small steps end where one import would =========================================================================== */
{
  const steps = [
    [doc('world', { regions: [{ name: 'daily', title: 'Daily life', in: 'mechanics' }, { name: 'deep', title: 'Deep', in: 'daily' }] })],
    [doc('region', { region: { name: 'daily' }, towers: [small('a'), small('b', { entrances: [{ name: 'e', needs: ['a'] }] }), small('c', { entrances: [{ name: 'e', needs: ['b', 'inertia'] }], questions: [one('q', 'g'), { ...one('w', 'g'), covers: { 'inertia/law': 50, 'b/g': 30 } }] })] })],
    [tower({ name: 'friction' }, 'deep'), tower({ name: 'a', questions: [{ name: 'q', covers: { 'friction/against': 80 } }] })],
    [doc('world', { regions: [{ name: 'daily', was: 'daily', in: null }] }), tower({ name: 'sea', was: 'b', groups: [{ name: 'h', was: 'g' }] })],
    [tower({ name: 'inertia', remove: { entrances: ['from-motion'] } }), tower({ name: 'c' }, 'newton')],
    [doc('region', { region: { name: 'daily' }, remove: { towers: ['a'] }, towers: [{ name: 'sea', entrances: [{ name: 'e', needs: [] }] }] })],
    [doc('world', { regions: [{ name: 'daily', in: 'newton' }], remove: { shelves: ['never'] } }), tower({ name: 'c', questions: [{ name: 'w', covers: { 'sea/h': 40 } }] })]
  ];
  let l = base;
  for (const step of steps) l = (await importInto([l], step)).layer;
  const s = stateOf([l]);
  const all = [M.exportWorld(s), ...await Promise.all(M.exportedRegions(s).map((r) => M.exportRegion(s, r)))];
  const fresh = stateOf([(await importInto([start('fresh', 'motion')], all)).layer]);
  /** What is computed, by name instead of number. */
  const computed = async (state) => {
    const { world } = state, names = new Map();
    const out = { heights: Object.fromEntries([...world.towers.values()].map((t) => [t.name, [t.height, world.regions.get(t.region).name]]).sort()), problems: world.problems, reach: {}, uses: {} };
    for (const r of state.own.regions.values()) for (const ref of r.data.packs) for (const t of (await state.file(world.id, ref, 'pack')).towers) { const n = world.towers.get(t.id).name; for (const g of t.groups) names.set(`${t.id}#${g.n}`, `${n}/${g.name}`); for (const x of t.questions) names.set(`${t.id}?${x.n}`, `${n}?${x.name}`); }
    for (const [id, r] of state.own.regions) {
      if (r.data.reach !== undefined) for (const [key, list] of Object.entries((await state.file(world.id, r.data.reach, 'reach')).reach)) if (list.length > 0) out.reach[names.get(key)] = list.map(([g, share]) => [names.get(g), share]).sort();
      out.uses[world.regions.get(id).name] = r.data.uses.map((u) => world.regions.get(u).name).sort();
    }
    return JSON.stringify([out.heights, out.problems, Object.entries(out.reach).sort(), Object.entries(out.uses).sort()]);
  };
  check('seven steps: heights, reach and uses as from one import', await computed(s), await computed(fresh));
  check('… and every tower stands in its region, apart from the others', [...s.world.towers.values()].every((t) => s.world.regions.get(t.region).land.some((c) => (t.x - c.x) ** 2 + (t.y - c.y) ** 2 < c.r ** 2) && [...s.world.towers.values()].every((o) => o === t || (o.x - t.x) ** 2 + (o.y - t.y) ** 2 > 1)));
  let b = l;
  for (let i = 0; i < 3; i += 1) b = (await M.takeBack(b)).layer;
  check('three steps back: whole, and the import after it works', [b.faults, stateOf([b]).world.problems, (await importInto([b], steps[4])).layer.faults], [[], [], []]);
}

/* == 8. Taking back ======================================================================================================= */
{
  const two = (await importInto([base], [tower(small('late'), 'newton'), tower({ name: 'inertia', title: 'Other' })])).layer;
  const id = T('late', stateOf([two]).world).id;
  const back = await M.takeBack(two);
  check('taken back: as before', [back.ok, still(back.layer) === still(base), back.layer.faults], [true, true, []]);
  check('taken back: the numbers stay used', [back.layer.world.data.next, back.layer.world.data.state], [two.world.data.next, 3]);
  const three = (await importInto([back.layer], [tower(small('late'), 'newton')])).layer;
  const anew = T('late', stateOf([three]).world).id;
  check('the same tower afterwards has another number', anew !== id);
  const q1 = (await contentOf([two], 'late')).questions[0].n, q2 = (await contentOf([three], 'late')).questions[0].n;
  check('and so have its questions', q2 > q1);
  check('the first import can be taken back too', await (async () => { const b = await M.takeBack(back.layer); return [b.ok, b.layer.regions.size, b.layer.world.data.next.tower]; })(), [true, 0, two.world.data.next.tower]);
}

/* == 9. A large region ==================================================================================================== */
{
  const towers = [...Array(1000)].map((_, i) => small(`t${i}`, {
    entrances: [{ name: 'e', needs: i < 10 ? [] : [`t${i - 10}`, `t${i - 7 < 0 ? 0 : i - 7}`] }], groups: [{ name: 'g', title: 'G' }, { name: 'h', title: 'H' }],
    questions: [...Array(8)].map((__, k) => (k === 7 && i > 0 ? { ...one(`q${k}`, 'g'), covers: { [`t${i - 1}/g`]: 50 } } : one(`q${k}`, k % 2 === 0 ? 'g' : 'h', `Question ${k} of ${i}?`)))
  }));
  const big = [doc('world', { world: { title: 'Big', language: 'en' }, regions: [{ name: 'all', title: 'All' }] }, 'big'), doc('region', { region: { name: 'all' }, towers }, 'big')];
  const empty2 = start('big', 'big');
  let t0 = performance.now();
  const p = await M.plan(big, stateOf([empty2]));
  const ms = performance.now() - t0;
  check('1,000 towers: no error', [refused(p).slice(0, 3), p.change?.files.size], [[], 12]);
  const { layer } = await M.commit(empty2, p.change);
  t0 = performance.now();
  const second = await M.plan(big, stateOf([layer]));
  const msAgain = performance.now() - t0;
  check('1,000 towers again: nothing', second.empty);
  t0 = performance.now();
  const little = await M.plan([tower({ name: 't500', slides: [{ name: 's', text: 'y' }] }, undefined, 'big')], stateOf([layer]));
  const msOne = performance.now() - t0;
  check('one tower of them: one pack', [little.changes.length, little.change.files.size], [1, 1]);
  console.log(`     1,000 towers, 8,000 questions: plan ${Math.round(ms)} ms, again ${Math.round(msAgain)} ms, one tower ${Math.round(msOne)} ms`);
  check('1,000 towers in under 10 s', ms < 10_000);
}

/* == 10. By itself, words, description ===================================================================================== */
for (const [id, d] of [['orbis-world', M.exampleWorld()], ['orbis-region', M.exampleRegion()], ['orbis-region', M.exampleAddition()], ['orbis-tower', M.exampleTower()], ['orbis-tower', JSON.stringify(examples)]]) {
  const r = await M.checkImport(id, d);
  check(`check_import ${id}: fine by itself`, [r.ok, r.messages.map((m) => m.level), r.messages.every((m) => m.text.includes('“lex” has no collection yet'))], [true, d.format === M.exampleWorld().format || typeof d === 'string' ? ['warning'] : [], true]);
}
{
  const r = await M.checkImport('orbis-tower', tower({ name: 'inertia', title: 'x', slides: [{ name: 'a', text: 'b' }] }));
  check('check_import of a partial document: fine, and says what it could not see', [r.ok, r.note.includes('inertia')], [true, true]);
  const bad = await M.checkImport('orbis-tower', tower({ ...small('x'), height: 3, questions: [{ ...one('q', 'g'), covers: { 'far/away': 200 } }] }, 'r'));
  check('check_import: errors that need no world', bad.messages.map((m) => m.level), ['error', 'error']);
  check('check_import: broken JSON is one error', (await M.checkImport('orbis-region', '{ "format"')).messages.length, 1);
}
/* Those of filters: `app-orbis-filter-import-check.mjs`; those of slides that are told: `app-orbis-told-check.mjs`; those of stories: `app-orbis-story-check.mjs`. */
const ofFilters = (c) => /^(filter|own|missingQuestion|says|twoPictures|picture(?!Missing)|story|media|sync)/.test(c);
check('every error was seen', M.ERRORS.filter((c) => !seenCodes.has(c) && !ofFilters(c)), ['notReadable', 'stackProblem']);
seenWarnings.add('shelfOpen');
check('every warning was seen', M.WARNINGS.filter((c) => !seenWarnings.has(c) && !ofFilters(c)), []);
{
  const broken = new Map(disk.files);
  disk.files.clear();
  await errors('notReadable', [inertia({ title: 'y' })], '');
  for (const [k, v] of broken) disk.files.set(k, v);
}
for (const lang of ['en', 'de', 'pl']) {
  await useLocale(lang);
  const all = [...M.ERRORS, ...M.WARNINGS].flatMap((code) => { const w = M.findingWords({ code, document: 0, path: '', thing: '', values: { want: 'list', field: 'covers' } }); return [w.says, w.todo]; });
  check(`${lang}: words for every finding`, all.filter((x) => x.includes('orbisImport') || x === ''), []);
  const text = ['world', 'region', 'tower'].map((k) => M.orbisDescription(k)).join('\n');
  check(`${lang}: the descriptions have every word`, [text.includes('orbisImport'), text.length > 12_000], [false, true]);
}
await useLocale('en');
{
  const guide = M.orbisGuide((await readFile(new URL('../../templates/cogita/orbis-AI.md', import.meta.url), 'utf8')).replace(/\r\n/g, '\n'));
  check('the guide is filled in', [/<!--orbis/.test(guide), guide.includes('orbisImport')], [false, false]);
  const blocks = [...guide.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => JSON.parse(m[1])).filter((d) => typeof d.format === 'string');
  check('every document of the guide is right by itself', await Promise.all(blocks.map(async (d) => (await M.checkImport(d.format.replace('recreatio/', ''), d)).messages.map((m) => m.text).filter((x) => !x.includes('has no collection yet')))), blocks.map(() => []));
}
} catch (e) { stopped(e); }
finish('Orbis import');
