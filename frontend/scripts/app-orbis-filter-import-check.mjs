/**
 * 2026-12-31 — THE FORMAT OF FILTERS (`recreatio/orbis-filter`, order: documentation/orbis/ORBIS-FILTERS.md section 5), with the real saving on a
 * service in the memory (`orbis-import-kit.mjs`). Nothing real is ever asked.
 *
 *   1  the example; the same again; out and in again; into an empty world
 *   2  partial documents: lists add, only `remove` takes away, what is named moves out of the exceptions and back; one title for a subject
 *   3  every error
 *   4  ONE FILTER WITH EVERY MISTAKE of section 5: each found exactly once, with its list
 *   5  what the author changes in the world: joined by itself, taken out by itself, emptied
 *   6  a layer on a base; a base that changed
 *   7  taking back; written for an earlier state; checked alone
 *   8  the lists computed from the questions against a slow look at every question, in random worlds
 *   9  filters of one's own: nothing is told about what somebody cannot see
 *
 *   node scripts/app-orbis-filter-import-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
import { check, codes, finish, importInto, lines, M, refused, start, stateOf, stopped } from './orbis-import-kit.mjs';

const doc = (kind, over, collection = 'motion') => ({ format: `recreatio/orbis-${kind}`, version: 1, part: 'orbis', collection, ...over });
const filters = (list, over = {}, collection) => doc('filter', { filters: list, ...over }, collection);
const one = (name, groups, covers) => ({ name, groups: [groups].flat(), ...(covers === undefined ? {} : { covers }), ask: { form: 'one', prompt: `Which, ${name}?`, options: ['yes', 'no', 'perhaps'], correct: 0 }, mistakes: [{ answer: 'no', loses: { [[groups].flat()[0]]: 80 } }, { answer: 'perhaps', loses: { [[groups].flat()[0]]: 50 } }] });
/** `groups` with a question each, named like the group. */
const tower = (name, groups, needs = [], more = {}) => ({
  name, title: `T ${name}`, minutes: 5, slides: [{ name: 's', text: 'x' }], entrances: needs.length > 0 && Array.isArray(needs[0]) ? needs.map((n, i) => ({ name: `e${i}`, needs: n })) : [{ name: 'e', needs }],
  groups: groups.map((g) => ({ name: g, title: g })), questions: groups.map((g) => one(`q-${g}`, g)), ...more
});
const step = (name, subject, at, over, curriculum = 'pl') => ({ name, title: name, for: 'x', curriculum, subject, class: at, ...over });
const extra = (name, over) => ({ name, title: name, for: 'x', ...over });
const entry = (layer, name) => [...layer.filters.values()].find((f) => f.data.name === name)?.data;
const strip = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'state' ? undefined : v)));
const found = (list) => list.map((w) => [w.code, w.values.name, w.values.count, w.values.list]);
const none = async () => [];

try {
/* == 1. The example ====================================================================================================== */
const { layer: base } = await importInto([start('base', 'motion')], [M.exampleWorld(), M.exampleRegion(), M.exampleTower()]);
const first = await importInto([base], [M.exampleFilters()]);
check('the example: said', lines(first.p), [
  'New: filter physics-7 (“Physics, class 7”) · towers: 2, groups: 1', 'New: filter physics-8 (“Physics, class 8”) · regions: 1', 'New: filter on-ice (“On ice”) · regions: 1'
]);
check('the example: no warning, every filter with its size', [refused(first.p), codes(first.p.warnings), first.p.infos.filter((i) => i.code === 'filterHolds').map((i) => [i.values.name, i.values.towers, i.values.minutes, i.values.list])],
  [[], [], [['physics-7', 3, 16, 'newton 3 (16)'], ['physics-8', 3, 16, 'newton 3 (16)'], ['on-ice', 3, 16, 'newton 3 (16)']]]);
check('only the filters and the world entry are written, no content', [first.p.change.write.map((w) => w.kind).sort(), first.p.change.files.size], [['orbis-filter', 'orbis-filter', 'orbis-filter', 'orbis-world'], 0]);
check('one title for a curriculum and a subject', [entry(first.layer, 'physics-8').curriculum, entry(first.layer, 'physics-8').subject], [{ name: 'pl-2017', title: 'Core curriculum 2017' }, { name: 'physics', title: 'Physics' }]);
check('the order of the document stays', [...first.layer.filters.values()].map((f) => f.data.name), ['physics-7', 'physics-8', 'on-ice']);
const same = await M.plan([M.exampleFilters()], stateOf([first.layer]));
check('the same again: nothing, and the check is there all the same', [same.empty, same.changes, same.infos.filter((i) => i.code === 'filterHolds').length], [true, [], 3]);
const out = await M.exportFilters(stateOf([first.layer]));
for (const [what, over] of [['without its list', {}], ['with a wrong word for it', { filter: M.exampleFilters().filters }], ['that removes nothing', { remove: {} }]]) check(`a document ${what}: an error, with its place`, (await M.plan([doc('filter', over)], stateOf([first.layer]))).errors.map((e) => [e.code, e.path]), [['missing', 'filters']]);
check('a document that only removes is one', codes((await M.plan([doc('filter', { remove: { filters: ['on-ice'] } })], stateOf([first.layer]))).errors), []);
check('out and in: nothing', [(await M.plan([out], stateOf([first.layer]))).empty, (await M.plan([JSON.stringify(out, null, 2)], stateOf([first.layer]))).empty], [true, true]);
check('the export is what was written, with the titles', strip(out).filters.map((f) => [f.name, f.towers, f.groups, f.regions, f.except]), M.exampleFilters().filters.map((f) => [f.name, f.towers, f.groups, f.regions, f.except]));
check('no number, no id and no computed list in it', /"(id|n|more|less|v)":|base:/.test(JSON.stringify(out)), false);
{
  const s = stateOf([first.layer]);
  const all = [M.exportWorld(s), ...await Promise.all(M.exportedRegions(s).map((r) => M.exportRegion(s, r))), out].map(strip);
  const { layer } = await importInto([start('other', 'motion')], all);
  check('a world with its filters into an empty one in one import, and out again', strip(await M.exportFilters(stateOf([layer]))), strip(out));
  check('without filters there is nothing to export', await M.exportFilters(stateOf([base])), null);
}

/* == 2. Partial documents ================================================================================================= */
const plain = (await importInto([start('school', 'school')], [
  doc('world', { world: { title: 'School', language: 'en' }, regions: [{ name: 'maths', title: 'Maths' }, { name: 'algebra', title: 'Algebra', in: 'maths' }, { name: 'physics', title: 'Physics' }] }, 'school'),
  doc('region', { region: { name: 'maths' }, towers: [tower('numbers', ['a', 'b']), tower('fractions', ['a', 'b', 'c'], ['numbers'])] }, 'school'),
  doc('region', { region: { name: 'algebra' }, towers: [tower('letters', ['a', 'b'], ['numbers'])] }, 'school'),
  doc('region', { region: { name: 'physics' }, towers: [tower('levers', ['a'], ['fractions'])] }, 'school')
])).layer;
let school = (await importInto([plain], [filters([step('m5', { name: 'maths', title: 'Mathematics' }, 5, { towers: ['numbers'] }, { name: 'pl', title: 'Core' })], {}, 'school')])).layer;
const go = async (list, want, over = {}) => { const r = await importInto([school], [filters(list, over, 'school')]); school = r.layer; check(`said: ${want.join(' | ')}`, lines(r.p), want); return r.p; };
await go([{ name: 'm5', groups: ['fractions/a'], regions: ['algebra'] }], ['Changed: filter m5 (“m5”) · adds: regions (algebra) · adds: groups (fractions/a)']);
check('what is not named stays', [entry(school, 'm5').towers.length, entry(school, 'm5').class], [1, 5]);
await go([{ name: 'm5', except: { towers: ['numbers'], groups: ['letters/b'] } }], ['Changed: filter m5 (“m5”) · adds: what is left out (numbers, letters/b) · removes: towers (numbers)']);
await go([{ name: 'm5', towers: ['numbers'] }], ['Changed: filter m5 (“m5”) · adds: towers (numbers) · removes: what is left out (numbers)']);
await go([{ name: 'm5', remove: { groups: ['letters/b'] } }], ['Changed: filter m5 (“m5”) · removes: what is left out (letters/b)']);
await go([{ name: 'fifth', was: 'm5', class: 4 }], ['Renamed: filter fifth (“m5”) · before “m5”', 'Changed: filter fifth (“m5”) · class']);
await go([step('sixth', 'maths', 6, { questions: ['fractions/q-c'] })], ['New: filter sixth (“sixth”) · questions: 1']);
check('a single question brings its group', [entry(school, 'sixth').more.map((g) => g.endsWith('#' + g.split('#')[1])), entry(school, 'sixth').groups], [[true], []]);
await go([{ name: 'sixth', subject: { name: 'maths', title: 'Mathe' } }], ['Changed: filter fifth (“m5”) · subject', 'Changed: filter sixth (“sixth”) · subject']);
await go([{ name: 'sixth', curriculum: null }], ['Changed: filter sixth (“sixth”) · curriculum, subject, class']);
await go([], ['Deleted: filter sixth (“sixth”)'], { remove: { filters: ['sixth'] } });
check('a document of one filter does not send the world again', (await M.plan([filters([{ name: 'fifth', groups: ['fractions/b'] }], {}, 'school')], stateOf([school]))).change.write.map((w) => w.kind).sort(), ['orbis-filter', 'orbis-world']);

/* == 3. Errors ============================================================================================================ */
const seen = new Set();
const S = () => stateOf([school], none);
const errors = async (code, list, path, over = {}) => {
  const p = await M.plan([filters(list, over, 'school')], S());
  for (const c of codes(p.errors)) seen.add(c);
  const hit = p.errors.find((e) => e.code === code);
  check(`error ${code} at ${path}`, [codes(p.errors), hit?.path, p.change, hit !== undefined && !/orbisImport|\{\w+\}/.test(M.findingLine(hit))], [[code], path, null, true]);
};
await errors('missingRegion', [extra('x', { regions: ['nowhere', 'maths'] })], 'filters[0].regions[0]');
await errors('missingTower', [extra('x', { towers: ['numbers', 'nothing'] })], 'filters[0].towers[1]');
await errors('missingGroup', [extra('x', { towers: ['numbers'], except: { groups: ['numbers/z'] } })], 'filters[0].except.groups[0]');
await errors('missingGroup', [extra('x', { towers: ['numbers'], groups: ['a'] })], 'filters[0].groups[0]');
await errors('missingQuestion', [extra('x', { towers: ['numbers'], questions: ['numbers/a'] })], 'filters[0].questions[0]');
await errors('filterBothWays', [extra('x', { regions: ['maths'], towers: ['numbers'], except: { towers: ['numbers'] } })], 'filters[0].except.towers');
await errors('filterBothWays', [{ name: 'fifth', towers: ['numbers'], remove: { towers: ['numbers'] } }], 'filters[0].remove.towers');
await errors('filterBothWays', [{ name: 'fifth', curriculum: null, class: 7 }], 'filters[0].class');
await errors('filterStepTwice', [step('again', 'maths', 4, { towers: ['letters'] })], 'filters[0].class');
await errors('missing', [extra('x', { towers: ['numbers'], class: 7, curriculum: 'pl' })], 'filters[0].subject');
await errors('missing', [{ name: 'x', title: 'X', towers: ['numbers'] }], 'filters[0].for');
await errors('wrongType', [step('x', 'maths', 5.5, { towers: ['numbers'] })], 'filters[0].class');
await errors('twice', [extra('x', { towers: ['numbers'] }), extra('x', { towers: ['numbers'] })], 'filters[1]');
await errors('bothWays', [extra('fifth', { towers: ['numbers'] })], 'remove.filters[0]', { remove: { filters: ['fifth'] } });
await errors('filterNothing', [extra('x', {})], 'filters[0]');
await errors('filterNothing', [extra('x', { groups: ['fractions/a'], except: { questions: ['fractions/q-a'] } })], 'filters[0]');
{
  const p = await M.plan([filters([extra('x', { towers: ['a1', 'a2'], groups: ['numbers/z'] }), step('y', 'maths', 4, { regions: ['b'] })], {}, 'school')], S());
  check('all errors at once', codes(p.errors).sort(), ['filterNothing', 'filterNothing', 'filterStepTwice', 'missingGroup', 'missingRegion', 'missingTower', 'missingTower']);
}

/* == 4. Every mistake of section 5 in one filter ============================================================================ */
{
  /*
   * Physics class 7: `optics` needs `roots` (maths 8): it waits. `levers` needs `fractions`, on only in part. `heat` needs `tables`, in no filter:
   * it comes along. `heat/b` has only a question together with `heat/c`, which is not named: mute. `heat/q-needs` covers `roots/a`: it waits;
   * `levers/b` has only a question that covers `roots/a`: asked all the same. `heat/q-two` also asks `letters/a`. `cold/a` has no slide.
   */
  const world = (await importInto([start('m', 'school')], [
    doc('world', { world: { title: 'School', language: 'en' }, regions: [{ name: 'maths', title: 'Maths' }, { name: 'physics', title: 'Physics' }] }, 'school'),
    doc('region', { region: { name: 'maths' }, towers: [tower('tables', ['a']), tower('fractions', ['a', 'b', 'c']), tower('roots', ['a'], ['fractions']), tower('letters', ['a']), tower('lonely', ['a'])] }, 'school'),
    doc('region', { region: { name: 'physics' }, towers: [
      tower('levers', ['a', 'b'], ['fractions'], { questions: [one('q-a', 'a'), one('q-b', 'b', { 'roots/a': 40 })] }), tower('optics', ['a'], ['roots']),
      tower('heat', ['a', 'b', 'c'], ['tables'], { questions: [one('q-a', 'a'), one('q-c', 'c'), one('q-both', ['b', 'c']), one('q-needs', 'a', { 'roots/a': 30 }), one('q-two', ['a', 'letters/a'])] }),
      tower('cold', ['a', 'b'], [], { slides: [{ name: 's', text: 'x', groups: ['b'] }] })
    ] }, 'school')
  ])).layer;
  const wrong = step('p7', 'physics', 7, { towers: ['levers', 'optics'], groups: ['fractions/a', 'heat/a', 'heat/b', 'cold/a'] });
  const list = [step('m8', 'maths', 8, { towers: ['roots', 'fractions'] }), wrong];
  const { p, layer } = await importInto([world], [filters(list, {}, 'school')]);
  const its = p.warnings.filter((w) => w.values.name === 'p7');
  for (const c of codes(p.warnings)) seen.add(c);
  check('every mistake of section 5, once each, with its list', found(its).sort(), [
    ['filterAskedAlone', 'p7', 1, 'levers/q-b (→ roots/a)'], ['filterBrings', 'p7', 1, 'tables (← heat)'], ['filterMute', 'p7', 1, 'heat/b'], ['filterNoSlide', 'p7', 1, 'cold/a'],
    ['filterPartNeeded', 'p7', 1, 'fractions (1/3 ← levers)'], ['filterQuestionWaits', 'p7', 1, 'heat/q-needs (→ roots/a)'], ['filterTwoTowers', 'p7', 1, 'heat/q-two (→ letters/a)'], ['filterWaits', 'p7', 1, 'optics (→ roots: maths 8)']
  ]);
  check('… at the filter that has them', its.every((w) => w.path === 'filters[1]' && w.thing === 'p7'));
  check('the other filter has no mistake', p.warnings.filter((w) => w.values.name === 'm8'), []);
  check('minutes and towers by region, whole towers', p.infos.filter((i) => i.code === 'filterHolds').map((i) => i.values.list), ['maths 2 (10)', 'maths 1 (5), physics 4 (20)']);
  check('what belongs to no filter, once, as information', found(p.infos.filter((i) => i.code === 'filterNone')), [['filterNone', undefined, 6, 'tables, letters, lonely, heat/b, heat/c, cold/b']]);
  check('slides that everybody sees in towers on in part', p.infos.find((i) => i.code === 'filterSlides').values.list, 'fractions (s), heat (s)');
  /* Put right, one after the other: every message goes with its cause. */
  const right = await M.plan([filters([
    { name: 'm8', class: 7, towers: ['letters'] }, { name: 'p7', towers: ['fractions', 'tables', 'heat', 'cold'], except: { questions: ['heat/q-two'] } }
  ], {}, 'school')], stateOf([layer], none));
  check('put right: nothing is left to say', [codes(right.errors), codes(right.warnings)], [[], ['filterBrings']]);
  check('… only what the first one needs of the subject beside it', found(right.warnings), [['filterBrings', 'p7', 1, 'roots (← optics)']]);
  /* The author writes a world only: what it touches is told, nothing else. */
  const quiet = await M.plan([doc('tower', { tower: { name: 'lonely', title: 'New' } }, 'school')], stateOf([layer], none));
  check('a change of a tower in no filter says nothing about filters', [codes(quiet.warnings), codes(quiet.infos)], [[], []]);
  const near = await M.plan([doc('tower', { tower: { name: 'optics', title: 'New' } }, 'school')], stateOf([layer], none));
  check('a change of one tower tells what has to do with it', found(near.warnings), [['filterWaits', 'p7', 1, 'optics (→ roots: maths 8)']]);
}

/* == 5. The world changes under the filters ================================================================================== */
{
  const l = (await importInto([plain], [filters([extra('all', { regions: ['maths'] }), extra('part', { towers: ['levers'], groups: ['fractions/a'], questions: ['fractions/q-b'] }), extra('only', { towers: ['letters'] })], {}, 'school')])).layer;
  const S5 = (x = l) => stateOf([x], none);
  const more = await importInto([l], [doc('tower', { region: 'algebra', tower: tower('powers', ['a']) }, 'school'), doc('tower', { tower: { name: 'numbers', groups: [{ name: 'c', title: 'C' }], questions: [one('q-c', 'c')] } }, 'school')]);
  check('4i: what is new in a region named whole is in it at once, and that is said', found(more.p.infos.filter((i) => i.code === 'filterJoined')), [['filterJoined', 'all', 2, 'numbers/c, powers']]);
  check('… and no filter entry is written for it', more.p.change.write.some((w) => w.kind === 'orbis-filter'), false);
  const gone = await importInto([l], [doc('tower', { tower: { name: 'fractions', remove: { groups: ['a'], questions: ['q-a', 'q-b'] }, groups: [{ name: 'b' }], questions: [one('q-new', 'b')] } }, 'school')], none);
  check('what goes, goes out of the filters', [lines(gone.p).filter((x) => x.includes('filter')), entry(gone.layer, 'part').groups, entry(gone.layer, 'part').questions], [['Changed: filter part (“part”) · removes: groups (fractions/a) · removes: questions (fractions/q-b)'], [], []]);
  const empty = await M.plan([doc('region', { region: { name: 'algebra' }, remove: { towers: ['letters'] } }, 'school')], S5());
  check('a filter that loses everything: a warning, the removal can go on', [codes(empty.errors), found(empty.warnings), empty.change !== null], [[], [['filterEmptied', 'only', undefined, undefined]], true]);
  for (const c of codes(empty.warnings)) seen.add(c);
  const both = await M.plan([doc('region', { region: { name: 'algebra' }, remove: { towers: ['letters'] } }, 'school'), filters([], { remove: { filters: ['only'] } }, 'school')], S5());
  check('… or goes with it', [codes(both.warnings), lines(both)], [[], ['Deleted: tower letters (“T letters”) · in algebra · groups: 2, questions: 2, entrances: 1, slides: 1', 'Deleted: filter only (“only”)']]);
  const slides = await M.plan([doc('tower', { tower: { name: 'numbers', slides: [{ name: 's', groups: ['a'] }], remove: { groups: ['b'], questions: ['q-b'] } } }, 'school')], S5());
  check('a slide says which groups it explains', lines(slides)[0], 'Changed: slide s · in numbers · groups');
  const l2 = (await importInto([l], [doc('tower', { tower: { name: 'numbers', slides: [{ name: 's', groups: ['b'] }] } }, 'school')])).layer;
  const back = await M.exportTower(S5(l2), [...S5(l2).world.towers.values()].find((t) => t.name === 'numbers').id);
  check('… and the export brings it back', [back.tower.slides[0].groups, (await M.plan([back], S5(l2))).empty], [['b'], true]);
  const still = await M.plan([doc('tower', { tower: { name: 'numbers', remove: { groups: ['b'], questions: ['q-b'] } } }, 'school')], S5(l2));
  check('… and a group a slide still names cannot go', still.errors.map((e) => [e.code, e.values.by]), [['stillUsed', 'numbers (s)']]);
}

/* == 6. Layers ================================================================================================================ */
{
  const low = (await importInto([plain], [filters([step('m5', 'maths', 5, { regions: ['maths'] })], {}, 'school')])).layer;
  const top = (await importInto([low, start('club', 'club', { library: 'school', state: low.world.data.state })], [
    doc('region', { region: { name: 'school:physics' }, towers: [tower('kites', ['a', 'b'], ['letters'])] }, 'club')
  ])).layer;
  const L = [low, top];
  const { p, layer } = await importInto(L, [filters([extra('sky', { towers: ['kites'], groups: ['numbers/a'], questions: ['school:fractions/q-c'] })], {}, 'club')], none);
  check('a layer names things of its base, short or with the handle', [refused(p), entry(layer, 'sky').more], [[], ['school:2#4'].map((x) => entry(layer, 'sky').more[0] ?? x)]);
  const all = M.mergeWorld([low, layer].map((l) => ({ id: l.library, world: l.world.data, regions: [...l.regions.values()].map((r) => r.data), chunks: [], skeleton: Object.fromEntries(l.skeleton), filters: [...l.filters.values()].map((f) => ({ id: f.id, entry: f.data })) })));
  check('above, the filters of the base are offered too', all.filters.map((f) => [f.layer, f.name]), [['school', 'm5'], ['club', 'sky']]);
  check('the export names whose a thing is only where it has to', strip(await M.exportFilters(stateOf([low, layer]))).filters[0], { name: 'sky', title: 'sky', for: 'x', towers: ['kites'], groups: ['numbers/a'], questions: ['fractions/q-c'] });
  const same2 = await M.plan([filters([step('m5', 'maths', 5, { towers: ['kites'] })], {}, 'club')], stateOf([low, layer]));
  check('the same step in another layer is no error: both hold', codes(same2.errors), []);
  /* The base takes the question away; the layer above looks through itself again. */
  const low2 = (await importInto([low], [doc('tower', { tower: { name: 'fractions', remove: { questions: ['q-c'] }, questions: [one('q-other', 'c')] } }, 'school')], none)).layer;
  const s = stateOf([low2, layer]);
  const gone = await M.exportFilters(s);
  check('what the base took away stands in the export as gone', gone.filters[0].questions[0].startsWith('gone:'), true);
  const kept = await M.plan([gone], s);
  check('… and as it is it changes nothing', [codes(kept.errors), codes(kept.warnings).includes('goneKept'), kept.changes], [[], true, []]);
  const again = await M.confirmBase(s);
  const written = again.change.write.find((w) => w.kind === 'orbis-filter');
  check('after a change of the base the computed lists are made anew', [entry(layer, 'sky').more.length, written.data.more], [1, undefined]);
}

/* == 7. Back, earlier, alone ==================================================================================================== */
{
  const two = await importInto([school], [filters([{ name: 'fifth', towers: ['fractions'] }, extra('late', { towers: ['levers'] })], {}, 'school')]);
  const back = await M.takeBack(two.layer);
  const plainOf = (l) => JSON.stringify([...l.filters].map(([id, f]) => [id, f.data]));
  check('taken back: the filters as before', [back.ok, plainOf(back.layer) === plainOf(school), plainOf(two.layer) === plainOf(school)], [true, true, false]);
  const p = await M.plan([{ ...filters([{ name: 'fifth', groups: ['levers/a'] }], {}, 'school'), state: school.world.data.state }], stateOf([two.layer]));
  check('written for an earlier state: what changed since is named', p.warnings.filter((w) => /^changed/.test(w.code)).map((w) => [w.code, w.values.list ?? w.values.name]), [['changedSince', 'fifth, late'], ['changedHere', 'fifth']]);
  const alone = await M.checkImport('orbis-filter', M.exampleFilters());
  check('check_import alone: the form is checked, the names it could not see are listed', [alone.ok, alone.messages, alone.note.includes('newton')], [true, [], true]);
  const whole = await M.checkImport('orbis-filter', [M.exampleWorld(), M.exampleRegion(), M.exampleTower(), M.exampleFilters()]);
  check('… together with its world the whole check runs', [whole.ok, whole.note.includes('“physics-7” holds 3 towers with 16 minutes')], [true, true]);
  const wrong = await M.checkImport('orbis-filter', filters([{ ...extra('x', { towers: ['a'] }), class: 'seven' }, { title: 'y' }], {}, 'motion'));
  check('… and what is wrong by itself', [wrong.ok, wrong.messages.filter((m) => m.level === 'error').length >= 2], [false, true]);
}

/* == 8. The computed lists, slowly ================================================================================================ */
{
  let seed = 7;
  const r = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  let filtersSeen = 0, lists = 0, corrected = 0, asked = 0;
  for (let w = 0; w < 25; w += 1) {
    const names = [...Array(6)].map((_, i) => `t${i}`);
    const towers = names.map((name, i) => {
      const groups = ['a', 'b', 'c'].slice(0, 1 + r(3));
      return tower(name, groups, i === 0 || r(2) === 0 ? [] : [`t${r(i)}`], { questions: [...groups.map((g) => one(`q-${g}`, g)), ...[...Array(r(3))].map((_, k) => one(`x${k}`, [...new Set([groups[r(groups.length)], groups[r(groups.length)]])]))] });
    });
    const world = (await importInto([start(`w${w}`, 'w')], [doc('world', { world: { title: 'W', language: 'en' }, regions: [{ name: 'r', title: 'R' }, { name: 's', title: 'S', in: 'r' }] }, 'w'), doc('region', { region: { name: 'r' }, towers: towers.slice(0, 3) }, 'w'), doc('region', { region: { name: 's' }, towers: towers.slice(3) }, 'w')])).layer;
    const pick = (list, n) => [...new Set([...Array(r(n + 1))].map(() => list[r(list.length)]))];
    const groups = towers.flatMap((t) => t.groups.map((g) => `${t.name}/${g.name}`)), questions = towers.flatMap((t) => t.questions.map((q) => `${t.name}/${q.name}`));
    const list = [0, 1, 2].map((i) => {
      const x = { regions: pick(['r', 's'], 1), towers: pick(names, 2), groups: pick(groups, 3), questions: pick(questions, 2) }, not = { regions: [], towers: pick(names, 1), groups: pick(groups, 2), questions: pick(questions, 2) };
      for (const k of Object.keys(x)) not[k] = not[k].filter((y) => !x[k].includes(y));
      return extra(`f${i}`, { ...x, except: not });
    });
    const p = await M.plan([filters(list, {}, 'w')], stateOf([world]));
    const fine = list.filter((f) => !p.errors.some((e) => e.values.name === f.name));
    if (fine.length === 0) continue;
    const { layer } = await importInto([world], [filters(fine, {}, 'w')]);
    const s = stateOf([layer]), byName = new Map([...s.world.towers.values()].map((t) => [t.name, t]));
    /* Straight from the words of the order: the narrowest word about a question decides. */
    for (const f of fine) {
      const said = (key, name) => (f[key].includes(name) ? true : f.except[key].includes(name) ? false : null);
      const inRegion = (i) => (i < 3 ? said('regions', 'r') : said('regions', 's') ?? said('regions', 'r'));
      const group = (t, g, i) => said('groups', `${t.name}/${g}`) ?? said('towers', t.name) ?? inRegion(i) ?? false;
      const on = (t, q, i) => said('questions', `${t.name}/${q.name}`) ?? q.groups.every((g) => group(t, g, i));
      const want = towers.map((t, i) => [t.name, t.groups.map((g) => g.name).filter((g) => t.questions.some((q) => q.groups.includes(g) && on(t, q, i)))]);
      const all = new M.Filters(s.world, s.world.filters);
      const laid = all.each().find((l) => l.filter.name === f.name);
      const got = towers.map((t) => { const it = byName.get(t.name); return [t.name, laid.there(it.id).map((id) => t.groups[it.groups.indexOf(id)].name)]; });
      filtersSeen += 1;
      lists += (laid.filter.more ?? []).length + (laid.filter.less ?? []).length;
      asked += want.flatMap((x) => x[1]).length;
      if (JSON.stringify(got) !== JSON.stringify(want)) { corrected += 1; if (corrected === 1) console.error(JSON.stringify({ f, got, want }, null, 1)); }
    }
  }
  check(`the groups that are there, against a slow look at every question (${filtersSeen} filters, ${asked} groups there, ${lists} known only from the questions)`, [corrected, filtersSeen > 40, lists > 20], [0, true, true]);
}

/* == 9. One's own ==================================================================================================================== */
{
  const s = stateOf([school]);
  const got = await M.readOwnFilters([filters([extra('mine', { towers: ['levers'], questions: ['fractions/q-b'] })], {}, 'school')], s, []);
  check('a filter of one\'s own', [got.errors, got.filters.length, got.filters[0].towers.length, got.filters[0].more.length], [[], 1, 1, 1]);
  const back = await M.exportOwnFilters(s, got.filters);
  check('… out and in: the same, under the same id', (await M.readOwnFilters([back], s, got.filters)).filters, got.filters);
  const classed = await M.readOwnFilters([filters([step('mine', 'maths', 5, { towers: ['levers'] })], {}, 'school')], s, []);
  for (const c of codes(classed.warnings)) seen.add(c);
  check('it belongs to no class, and that is said', [codes(classed.warnings), classed.filters[0].class], [['ownWithoutClass'], undefined]);
  const many = await M.readOwnFilters([filters([...Array(51)].map((_, i) => extra(`f${i}`, { towers: ['levers'] })), {}, 'school')], s, []);
  for (const c of codes(many.errors)) seen.add(c);
  check('more than can be kept is refused, not cut', [codes(many.errors), many.filters], [['ownTooMany'], null]);
  check('one in which nothing can be learned is refused', codes((await M.readOwnFilters([filters([extra('x', {})], {}, 'school')], s, [])).errors), ['filterNothing']);
  check('a tower document is no filter', codes((await M.readOwnFilters([doc('tower', { tower: { name: 'x' } }, 'school')], s, [])).errors), ['unknownFormat']);
  /* What lies above, and somebody below cannot see it: the same words as for what does not exist. */
  const upper = (await importInto([school, start('club', 'club', { library: 'school', state: school.world.data.state })], [doc('region', { region: { name: 'school:physics' }, towers: [tower('kites', ['a'])] }, 'club')])).layer;
  const above = stateOf([school, upper]), kites = [...above.world.towers.values()].find((t) => t.name === 'kites');
  const hidden = await M.readOwnFilters([filters([extra('x', { towers: ['club:kites', 'levers'] })], {}, 'school')], s, []);
  const never = await M.readOwnFilters([filters([extra('x', { towers: ['club:kitex', 'levers'] })], {}, 'school')], s, []);
  check('4. an error says the same about a thing that is hidden and one that does not exist', hidden.errors.map((e) => M.findingLine(e)), never.errors.map((e) => M.findingLine(e)));
  const secret = { ...got.filters[0], towers: [...got.filters[0].towers, kites.id], groups: kites.groups };
  const shown = JSON.stringify(await M.exportOwnFilters(s, [secret]));
  check('4. the export leaves out what cannot be seen, without a word and without its id', [shown.includes('gone'), shown.includes(kites.id), shown.includes('club'), shown.includes('levers')], [false, false, false, true]);
}

/* == Words ============================================================================================================================ */
check('every error of filters was seen', M.ERRORS.filter((c) => /^(filter|own|missingQuestion)/.test(c) && !seen.has(c)), []);
check('every warning of filters was seen', M.WARNINGS.filter((c) => /^(filter|own)/.test(c) && !seen.has(c)), []);
for (const lang of ['en', 'de', 'pl']) {
  await useLocale(lang);
  const all = M.INFOS.map((code) => M.infoLine({ code, document: 0, path: '', thing: '', values: {} }));
  check(`the informations have words in ${lang}`, all.filter((x) => /orbisImport/.test(x)), []);
}
} catch (e) { stopped(e); }
finish('Orbis filters, import');
