/**
 * 2026-12-25 — CIRCLES, nachgemessen (order „Circles", packages 2 and 3). Made-up collections only.
 *
 *   sets        statements in the narrower collection, wider first, cycles cut, a set of ten
 *   two         a public sermon with a song: the visitor reads the description, I read the words at the same place;
 *               nothing of the addition in the public collection (no id, no count, no name)
 *   four        one meeting, one original and three additions: four correct pages; a reader of participants and priests
 *               but not animators sees nothing of the animators
 *   table       what an addition may carry (ADDABLE), placeless fillings, place names unique, private work split off,
 *               links inwards found
 *   show as     „Show as …" reads the circle and its wider ones only; a visitor only the public ones
 *   move        a series of ten sermons, three made public: what goes, what stays behind, links left out, rights refused,
 *               the way back joins the addition again
 *   set         `recreatio/collection-set`: four circles in order, names between parts, a name pointing inwards stops it,
 *               the whole set checked per circle, an addition matched to the one there (a second import changes nothing)
 *   tidy        an old public collection of 24 entries, 22 twins in the new one: twins found by day+occasion, transcript and
 *               ISBN; two fields taken over; links elsewhere redirected; the rest moved; the old one empty but its records
 *   size        1,700 entries, 250 recordings, ten circles: sets and a comparison measured
 *   template    a group template brings four circles as data: readers and writers by position, what belongs to what,
 *               one area per set of readers; wrong lines left out with a warning
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-circles-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as C from '${app}library/circles';
export * as A from '${app}library/additions';
export * as M from '${app}library/movePlan';
export * as S from '${app}library/collectionSet';
export * as T from '${app}library/tidyPlan';
export * as BC from '${app}library/blueprintCircles';
export { readCommunity } from '${app}communities/communityJson';
export { pinAdditions } from '${app}library/CollectionSetImport';
export { checkImport } from '${app}importCheck/registry';
export { parseMarkup, markupPlaces } from '${app}library/libraryMarkup';
export { Blocks, PlaceFillsContext } from '${app}library/markupView';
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
const { C, A } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

const store = (libraryId, entries) => ({ libraryId, all: () => entries, get: (id) => entries.find((e) => e.id === id), byKey: (k) => entries.find((e) => e.key === k) });
const look = (...stores) => ({ get: (id) => stores.flatMap((s) => s.all()).find((e) => e.id === id), byKey: (k) => stores.flatMap((s) => s.all()).find((e) => e.key === k) });
const draw = (markup, lk, fills) => {
  const blocks = X.createElement(X.Blocks, { blocks: X.parseMarkup(markup), look: lk, notes: null, prefix: 'c-' });
  return X.renderToStaticMarkup(fills === undefined ? blocks : X.createElement(X.PlaceFillsContext.Provider, { value: { fills, mark: (id) => X.createElement('span', { 'data-mark': id }, `◐ ${id}`) } }, blocks));
};

/* == sets ======================================================================================================================== */
{
  const pub = store('pub', []);
  const priv = store('priv', [{ id: 'c1', kind: C.CIRCLE_KIND, data: { wider: ['PUB'] } }]);
  const sets = C.setsOfStores([pub, priv]);
  eq(sets.places.get('priv').wider, ['pub'], 'sets: the private one belongs to the public one (ids in lower case)');
  eq(sets.places.get('pub').narrower, ['priv'], 'sets: the wider one knows its narrower one only from the narrower statement');
  ok(pub.all().length === 0 && sets.setOf('pub').join() === 'pub,priv', 'sets: the public collection holds nothing; the set is computed');
  ok(!C.setsOfStores([store('lone', [])]).inSet('lone'), 'sets: a collection without a statement is in no set (works as today)');
  /* a cycle: a ← b ← c and c says it belongs to a's narrower b … */
  const cyc = C.circleSets([{ libraryId: 'b', wider: ['a'] }, { libraryId: 'c', wider: ['b'] }, { libraryId: 'a', wider: ['c'] }]);
  ok(cyc.cycles.length === 1 && cyc.cycles[0].from === 'c' && cyc.places.get('c').depth === 0 && cyc.places.get('b').depth === 2, 'sets: a statement that would close a cycle is left out and said');
  /* ten circles in a row, and one belonging to two */
  const ten = Array.from({ length: 10 }, (_, i) => ({ libraryId: `k${i}`, wider: i === 0 ? [] : [`k${i - 1}`] }));
  const tenSets = C.circleSets([...ten, { libraryId: 'side', wider: ['k3', 'k7'] }]);
  eq(tenSets.places.get('k9').wider, ['k0', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8'], 'sets: ten circles, the widest first');
  eq(tenSets.places.get('side').direct, ['k3', 'k7'], 'sets: one circle may belong to several wider ones');
  ok(tenSets.wider('k0', 'side') && !tenSets.wider('side', 'k0'), 'sets: wider is one way');
  eq(C.widerChoices('k3', ['k0', 'k3', 'k5', 'x'], tenSets), ['k0', 'x'], 'sets: a collection may not belong to its own narrower ones');
  eq(C.statementData(['B', 'a', 'b']), { wider: ['a', 'b'] }, 'sets: the statement is ids, once, sorted');
}

/* == two circles: a public sermon with a song ===================================================================================== */
{
  const body = 'Wstęp.\n\n::: pominięte {miejsce="piosenka" źródło="Pieśń o ciszy" powód="prawa autorskie"}\nSłowa piosenki „Pieśń o ciszy" — Anna Przykład\n:::\n\nZakończenie.';
  const text = { id: 't1', kind: 'text', data: { title: 'Kazanie o ciszy', body, status: 'final' } };
  const pub = store('pub', [text]);
  const addition = { id: 'add-1', kind: A.ADDITION_KIND, data: A.additionData('t1', { fill: { piosenka: 'Cisza, cisza nad wodą,\nnikt nie woła.' } }) };
  const priv = store('priv', [{ id: 'c1', kind: C.CIRCLE_KIND, data: { wider: ['pub'] } }, addition]);
  eq(X.markupPlaces(body), [{ name: 'piosenka', says: 'Słowa piosenki „Pieśń o ciszy" — Anna Przykład' }], 'two: the open place has its name and its description');
  const visitor = draw(body, look(pub));
  ok(visitor.includes('Pieśń o ciszy') && !visitor.includes('nikt nie woła') && !visitor.includes('data-markup-filled'), 'two: the visitor reads the description, not the words');
  const combined = A.combine(text, A.additionsTo('t1', [priv]), ['pub', 'priv']);
  const mine = draw(body, look(pub, priv), combined.fills);
  ok(mine.includes('nikt nie woła') && mine.includes('data-markup-filled="piosenka"') && mine.includes('data-mark="priv"'), 'two: I read the words at the same place, with the mark of their circle');
  ok(mine.indexOf('Wstęp') < mine.indexOf('nikt nie woła') && mine.indexOf('nikt nie woła') < mine.indexOf('Zakończenie'), 'two: at exactly that place');
  const publicResponse = JSON.stringify(pub.all());
  ok(!publicResponse.includes('add-1') && !publicResponse.includes('priv') && !publicResponse.includes('nikt nie woła') && !publicResponse.includes(A.ADDITION_KIND), 'two: the public collection carries no trace of the addition — no id, no name, no words');
  ok(!X.renderToStaticMarkup(X.createElement(X.Blocks, { blocks: X.parseMarkup('::: pominięte {miejsce="cicho"}\n:::'), look: look(pub), notes: null, prefix: 'c-' })).includes('lock'), 'two: a silent place draws no lock');
}

/* == four circles: one meeting =================================================================================================== */
{
  const body = [
    'Spotkanie: temat i data.',
    '::: pominięte {miejsce="ulotka"}\nUlotka dla uczestników\n:::',
    '::: pominięte {miejsce="plan"}\nPlan spotkania\n:::',
    '::: pominięte {miejsce="uwagi"}\nUwagi\n:::'
  ].join('\n\n');
  const meeting = { id: 'm1', kind: 'text', data: { title: 'Spotkanie 3', body } };
  const pub = store('pub', [meeting]);
  const part = store('part', [{ id: 's1', kind: C.CIRCLE_KIND, data: { wider: ['pub'] } }, { id: 'a1', kind: A.ADDITION_KIND, data: A.additionData('m1', { fill: { ulotka: 'ULOTKA-TEKST' } }) }]);
  const anim = store('anim', [{ id: 's2', kind: C.CIRCLE_KIND, data: { wider: ['part'] } }, { id: 'a2', kind: A.ADDITION_KIND, data: A.additionData('m1', { fill: { plan: 'PLAN-ANIMATOROW' } }) }]);
  const prie = store('prie', [{ id: 's3', kind: C.CIRCLE_KIND, data: { wider: ['anim'] } }, { id: 'a3', kind: A.ADDITION_KIND, data: A.additionData('m1', { fill: { uwagi: 'UWAGI-KAPLANOW' } }) }]);
  const all = [pub, part, anim, prie];
  const sets = C.setsOfStores(all);
  const page = (reads) => {
    const readable = all.filter((s) => reads.includes(s.libraryId));
    const order = ['pub', ...(sets.places.get('pub').narrower)];
    const c = A.combine(meeting, A.additionsTo('m1', readable.filter((s) => s.libraryId !== 'pub')), order);
    return draw(body, look(...readable), c.fills);
  };
  const words = (html) => ['ULOTKA-TEKST', 'PLAN-ANIMATOROW', 'UWAGI-KAPLANOW'].filter((w) => html.includes(w));
  eq(words(page(['pub'])), [], 'four: the visitor reads only the original');
  eq(words(page(['pub', 'part'])), ['ULOTKA-TEKST'], 'four: a participant reads the leaflet');
  eq(words(page(['pub', 'part', 'anim'])), ['ULOTKA-TEKST', 'PLAN-ANIMATOROW'], 'four: an animator reads the plan too');
  eq(words(page(['pub', 'part', 'anim', 'prie'])), ['ULOTKA-TEKST', 'PLAN-ANIMATOROW', 'UWAGI-KAPLANOW'], 'four: a priest reads everything');
  const gap = page(['pub', 'part', 'prie']);
  ok(words(gap).join() === 'ULOTKA-TEKST,UWAGI-KAPLANOW' && !gap.includes('anim') && !gap.includes('a2'), 'four: participants + priests but not animators — no hint of the animators\' part');
  eq([...C.readByCircle(sets, 'prie', 'part', () => false)].sort(), ['part', 'pub'], 'show as: a reader of „participants" reads that circle and its wider ones');
  eq([...C.readByCircle(sets, 'prie', 'visitor', (id) => id === 'pub')], ['pub'], 'show as: a visitor reads only the public circle');
}

/* == the table =================================================================================================================== */
{
  ok(A.mayAddTo('text') && A.mayAddTo('work') && A.mayAddTo('delivery') && A.mayAddTo('node') && A.mayAddTo('project') && A.mayAddTo('quote') && A.mayAddTo('person') && A.mayAddTo('lit_text'), 'table: texts, deliveries, nodes, projects, works, quotes, persons and liturgical texts take additions');
  eq(A.notAllowed('work', { fields: { libraryNumber: 'A-12', title: 'Inny' }, items: { files: [] } }), ['fields.title'], 'table: an addition may not change the title of the wider one');
  const piece = { id: 'w1', kind: 'work', data: { title: 'Pieśń', files: [{ id: 'f1', label: 'Nuty, 4 strony', place: 'nuty' }] } };
  const score = A.combine(piece, [{ entry: { id: 'x', kind: A.ADDITION_KIND, data: A.additionData('w1', { items: { files: [{ id: 'f2', label: 'Nuty', file: { file: 'abc', name: 'nuty.pdf' } }] }, fill: { nuty: { file: 'abc' } } }) }, libraryId: 'priv', of: 'w1' }], ['pub', 'priv']);
  ok(score.items.length === 1 && score.items[0].from === 'priv' && score.fills.get('nuty')?.[0].from === 'priv', 'table: a public piece, a private score — as an item and as the filling of its place');
  const gone = A.combine({ kind: 'text', data: { body: 'Bez miejsc.' } }, [{ entry: { id: 'y', kind: A.ADDITION_KIND, data: { of: 't', fill: { stare: 'Słowa' } } }, libraryId: 'priv', of: 't' }]);
  eq(gone.placeless.map((p) => p.name), ['stare'], 'table: a filling whose place disappeared is kept, „without a place"');
  eq(A.twicePlaces({ kind: 'text', data: { body: '::: pominięte {miejsce="a"}\n:::\n\n::: pominięte {miejsce="A"}\n:::' } }), ['A'], 'table: a place name stands once in its text');
  const split = A.splitPrivateWork('text', { title: 'T', improve: [{ text: 'poprawić' }], questions: [{ id: 'q1', text: '1987?' }], body: 'x' });
  ok(split !== null && split.keep.improve === undefined && split.keep.questions === undefined && split.items.questions.length === 1, 'table: notes to improve and open points leave a circle others read and go into the private addition');
  eq(A.inwardLinks(['p1', 'w1'], (id) => (id === 'p1' ? 'priv' : 'pub'), 'pub', (a, b) => a === 'pub' && b === 'priv'), ['p1'], 'table: a link from the public circle to a thing only in the private one is found (never saved as an id)');
  eq(A.additionData('T1', { fields: { summary: '' }, items: { questions: [] }, note: '  ' }), { of: 't1' }, 'table: an empty addition says only whose it is');
}

/* == a passage becomes an open place ============================================================================================ */
{
  const body = 'Wstęp.\n\nZwrotka pierwsza, słowa chronione.\n\nZakończenie za $1.';
  const name = A.freePlaceName(body);
  eq(name, 'miejsce-1', 'place: a free name for the first place');
  const block = A.placeBlock(name, 'Tu śpiewamy piosenkę.', 'prawa autorskie');
  const next = A.cutPassage(body, 'Zwrotka pierwsza, słowa chronione.', block);
  ok(next !== null && !next.includes('chronione') && next.includes('Zakończenie za $1.'), 'place: the passage leaves the text, the rest stays (also a dollar sign)');
  eq(X.markupPlaces(next).map((p) => p.name), ['miejsce-1'], 'place: the new open place is found by its name');
  eq(A.freePlaceName(next), 'miejsce-2', 'place: the next free name');
  eq(A.cutPassage(body + '\n\nZwrotka pierwsza, słowa chronione.', 'Zwrotka pierwsza, słowa chronione.', block), null, 'place: a passage standing twice is refused');
  eq(A.cutPassage(body, 'nie ma tego', block), null, 'place: a passage not in the text is refused');
  const filled = X.renderToStaticMarkup(X.createElement(X.PlaceFillsContext.Provider, { value: { fills: new Map([[name, [{ from: 'priv', value: 'Zwrotka pierwsza, słowa chronione.' }]]]), mark: () => null } }, X.createElement(X.Blocks, { blocks: X.parseMarkup(next) })));
  const bare = X.renderToStaticMarkup(X.createElement(X.Blocks, { blocks: X.parseMarkup(next) }));
  ok(filled.includes('chronione') && !bare.includes('chronione') && bare.includes('Tu śpiewamy piosenkę.'), 'place: my circle reads the words at the place, a visitor the description');
}

/* == moving outwards and inwards =============================================================================================== */
{
  const { M } = X;
  const series = Array.from({ length: 10 }, (_, i) => ({
    id: `t${i + 1}`, kind: 'text',
    data: { title: `Kazanie ${i + 1}`, date: `2026-03-${String(i + 1).padStart(2, '0')}`, body: `Słowa ${i + 1}.`, project: 'p1', status: 'ready',
      improve: [{ id: 'n1', text: 'poprawić wstęp' }], questions: [{ id: 'q1', text: 'który rok?' }],
      materials: [{ id: 'm1', text: 'Mapa' }, { id: 'm2', text: 'Propozycja AI', proposed: 'yes' }] }
  }));
  const pub = series.slice(0, 3).map((e) => ({ e, plan: M.planMoveOut(e) }));
  ok(pub.every(({ plan }) => plan.refused === null && plan.keep.title !== undefined && plan.keep.body !== undefined), 'move: three sermons go out with their words');
  ok(pub.every(({ plan }) => plan.keep.improve === undefined && plan.keep.questions === undefined && plan.keep.status === undefined && plan.keep.project === undefined), 'move: notes to improve, open points, status and the private project stay behind');
  eq(pub[0].plan.keep.materials.map((m) => m.id), ['m1'], 'move: a proposed item stays behind, the checked one goes');
  eq(pub[0].plan.behind, ['improve', 'materials', 'project', 'questions', 'status'], 'move: the preview names what stays behind');
  const add0 = M.behindAddition('T1', pub[0].plan);
  ok(add0.of === 't1' && add0.items.improve.length === 1 && add0.fields.status === 'ready' && A.notAllowed('text', add0).length === 0, 'move: what stays behind is a valid addition of the old circle');
  const shown = A.combine({ kind: 'text', data: pub[0].plan.keep }, [{ entry: { id: 'a', kind: A.ADDITION_KIND, data: add0 }, libraryId: 'priv', of: 't1' }], ['pub', 'priv']);
  ok(shown.fields.some((f) => f.key === 'status') && shown.items.some((i) => i.key === 'improve'), 'move: I still read the private part beside the public sermon');
  ok(JSON.stringify(pub.map((p) => p.plan.keep)).match(/poprawić|który rok|Propozycja|p1/) === null, 'move: nothing of the private part in the public entries');
  const node = { id: 'n7', kind: 'node', data: { title: 'Dzień 7', project: 'p1', parent: 'n0', text: 't7', notes: 'tylko dla mnie' } };
  const cut = M.leaveLinksOut(M.planMoveOut(node), ['p1', 'n0']);
  ok(cut.keep.project === undefined && cut.keep.parent === undefined && cut.fields.project === 'p1' && cut.keep.text === 't7', 'move: links to things that stay narrower are left out (kept in the addition), the rest goes');
  eq(M.planMoveOut({ kind: 'text', data: { title: 'Żywot', origin: 'quoted' } }).refused, 'quoted', 'move: a quoted text is refused');
  eq(M.refusalOf({ kind: 'lit_text', data: { entity_type: 'text_resource', edition_id: 'e1' } }, (id) => (id === 'e1' ? { entity_type: 'text_edition', permitted_usage: ['private'] } : undefined)), 'privateEdition', 'move: a liturgical text of a private-only edition is refused');
  eq(M.refusalOf({ kind: 'lit_edition', data: { entity_type: 'text_edition', permitted_usage: ['private', 'share'] } }), null, 'move: a shareable edition may go');
  const back = M.planMoveIn({ kind: 'text', data: { ...pub[0].plan.keep, body: 'Przed.\n\n::: pominięte {miejsce="piosenka"}\nTu piosenka.\n:::\n\nPo.' } },
    { id: 'a1', kind: A.ADDITION_KIND, data: { ...add0, fill: { piosenka: 'Słowa piosenki.' } } });
  ok(back.joined === 'a1' && back.filled === 1 && back.data.body === 'Przed.\n\nSłowa piosenki.\n\nPo.' && back.data.improve.length === 1 && back.data.status === 'ready', 'move: the way back joins the addition again, the words back at their place');
  eq(M.putBack('x', 'none', 'y'), 'x', 'move: a place that is not there leaves the words unchanged');
}

/* == one import for a set of circles ========================================================================================== */
{
  const { S } = X;
  const { readFile } = await import('node:fs/promises');
  const example = JSON.parse(await readFile('../templates/library/collection-set-example.json', 'utf8'));
  const read = S.readSet(example);
  ok('set' in read && read.set.circles.map((c) => c.id).join() === 'public,participants,animators,priests' && read.set.parts[0].circle === 'public', 'set: four circles widest first, parts in that order');
  eq(S.inwardNames(read.set), [], 'set: the narrower parts use the names of the wider one — allowed');
  const bad = structuredClone(example);
  bad.parts[0].document.entries[2].data.body += '\n\nSee [[the plan|@animators-plan]].';
  bad.parts[2].document.entries.push({ kind: 'text', key: 'animators-plan', data: { title: 'Plan' } });
  const r2 = S.readSet(bad);
  const inward = S.inwardNames(r2.set);
  ok(inward.length === 1 && inward[0].circle === 'public' && inward[0].madeIn[0] === 'animators', 'set: a wider circle using a name made only in a narrower one is found');
  const cyc = structuredClone(example); cyc.circles[0].belongsTo = ['priests'];
  ok('errors' in S.readSet(cyc), 'set: circles belonging to each other in a ring are refused');
  ok('errors' in S.readSet({ format: S.COLLECTION_SET_FORMAT, version: 1, name: 'x', circles: [{ id: 'a' }], parts: [{ circle: 'b', part: 'library', document: {} }] }), 'set: a part of an unknown circle is refused');
  const checked = await X.checkImport('collection-set', example);
  ok(checked.ok && checked.changes.some((l) => l.startsWith('Everyone · scriptorium')) && checked.changes.some((l) => l.startsWith('Participants · scriptorium')), 'set: the check runs every part with its own check, per circle — ' + checked.messages.map((m) => m.text).join(' | '));
  const blocked = await X.checkImport('collection-set', bad);
  ok(!blocked.ok && blocked.messages.some((m) => m.text.includes('@animators-plan')), 'set: the check stops at a name pointing inwards');
  const store = { libraryId: 'priv', all: () => [{ id: 'a1', kind: A.ADDITION_KIND, data: { of: 't1' } }], byKey: (k) => (k === 'meeting-1' ? { id: 't1' } : undefined), get: (id) => (id === 't1' ? { id } : undefined) };
  const pinned = X.pinAdditions({ entries: [{ kind: 'addition', data: { of: '@meeting-1', note: 'x' } }] }, store);
  eq(pinned.entries[0].id, 'a1', 'set: an addition without id is matched to the one already there — a second import changes it in place');
}

/* -- writing, and a full text only for its readers -------------------------------------------------------------------------- */
{
  const sets = C.circleSets([{ libraryId: 'priv', wider: ['pub'] }]);
  const isPublic = (id) => id === 'pub';
  /* what is written stands where it was written: an addition of the private circle never carries the public one's words */
  eq(A.notAllowed('text', { fields: { date: '2020-01-01', title: 'Other' } }).sort(), ['fields.date', 'fields.title'], 'writing: an addition in the private circle cannot change the public text\'s title or day');
  const beside = A.combine({ id: 't1', kind: 'text', data: { body: 'Public words.' } }, [{ entry: { id: 'z', kind: A.ADDITION_KIND, data: A.additionData('t1', { fields: { body: 'Private words.' } }) }, libraryId: 'priv', of: 't1' }], ['pub', 'priv']);
  ok(beside.fields.some((f) => f.key === 'body' && f.from === 'priv' && f.value === 'Private words.'), 'writing: private words stand beside the public ones, marked with their circle — never instead');
  ok(A.notAllowed('text', { fields: { project: 'p1' } }).length === 0, 'writing: what the private circle may add to a public text it adds (its own field beside it)');
  /* a public book, its full text in the private library: found only by whoever reads the private circle */
  const stores = { pub: [{ id: 'b1', kind: 'work', data: { title: 'A made-up book' } }], priv: [{ id: 'ft', kind: 'sourcetext', data: { work: 'b1', text: 'the silent harbour at dawn' } }] };
  const find = (as, word) => [...C.readByCircle(sets, 'priv', as, isPublic)].flatMap((id) => stores[id] ?? []).filter((e) => JSON.stringify(e.data).includes(word)).map((e) => e.id);
  eq(find('priv', 'harbour'), ['ft'], 'library: the full text is found by a reader of the private circle');
  eq(find('visitor', 'harbour'), [], 'library: a visitor searching finds nothing of the full text');
  eq(find('visitor', 'made-up book'), ['b1'], 'library: a visitor finds the public book');
}

/* -- tidy up: an old public collection, 24 entries, 22 twins ---------------------------------------------------------------- */
{
  const { T } = X;
  const old = [];
  const kept = [];
  for (let i = 1; i <= 8; i += 1) {
    const date = `2019-0${i}-1${i}`;
    old.push({ id: `ot${i}`, kind: 'text', key: `old-text-${i}`, data: { title: `Old sermon ${i}`, occasion: `Sunday ${i}`, ...(i <= 4 ? { date } : {}), ...(i === 1 ? { summary: 'Only the old one says this.' } : {}) } });
    old.push({ id: `od${i}`, kind: 'delivery', data: { texts: [`ot${i}`], date, occasion: `Sunday ${i}`, transcript: `Dear friends, this is the made-up transcript number ${i} of an old public collection.` } });
    kept.push({ id: `nt${i}`, kind: 'text', key: `text-${i}`, data: { title: `Sermon ${i}`, occasion: `sunday  ${i}`, date } });
    /* two deliveries are found only by the beginning of the transcript (another day written down) */
    kept.push({ id: `nd${i}`, kind: 'delivery', data: { texts: [`nt${i}`], date: i <= 6 ? date : '2020-01-01', occasion: `Sunday ${i}`, transcript: `Dear friends, this is the made-up transcript number ${i} of an old public collection.` } });
  }
  for (let i = 1; i <= 6; i += 1) {
    const isbn = ['9780306406157', '9783161484100', '9781861972712', '9780140449136', '9780199535569', '9780262033848'][i - 1];
    old.push({ id: `ow${i}`, kind: 'work', data: { title: `Book ${i}`, isbn: isbn.replace(/^(\d{3})(\d{1})/, '$1-$2-'), ...(i === 2 ? { publisher: 'Made-up Press' } : {}) } });
    kept.push({ id: `nw${i}`, kind: 'work', data: { title: `Book ${i} (new)`, isbn } });
  }
  old.push({ id: 'ox1', kind: 'text', data: { title: 'A text without a day', body: 'It names [[the first one|@ot1]] and [[a book|@ow2]].' } });
  old.push({ id: 'ox2', kind: 'person', data: { name: 'A made-up author' } });
  old.push({ id: 'olog', kind: 'importlog', data: { at: '2020-01-01', changes: [] } });
  const mine = [{ id: 'p1', kind: 'text', data: { title: 'My notes', body: 'See [[the old sermon|@ot3]] and [[the old book|@ow5]].' } }, { id: 'p2', kind: 'delivery', data: { texts: ['ot2'], date: '2025-01-01' } }];
  const O = { libraryId: 'old', entries: old };
  const N = { libraryId: 'new', entries: kept };
  const P = { libraryId: 'mine', entries: mine };
  eq(old.filter((e) => !T.BOOKKEEPING.has(e.kind)).length, 24, 'tidy: the old collection holds 24 entries (and its import record)');
  const cmp = T.compareCollections(O, [N]);
  eq(cmp.twins.length, 22, 'tidy: 22 twins found');
  eq(cmp.onlyHere.map((e) => e.id).sort(), ['ox1', 'ox2'], 'tidy: two only here');
  eq(cmp.bookkeeping, 1, 'tidy: the import record is the collection\'s own, never compared');
  eq(new Set(cmp.twins.map((t) => t.why)), new Set(['day', 'start', 'isbn']), 'tidy: all three look-alike rules found twins');
  ok(cmp.twins.find((t) => t.old.id === 'ot6')?.kept.id === 'nt6', 'tidy: a text without its own day is found through its delivery');
  ok(cmp.twins.find((t) => t.old.id === 'od7')?.why === 'start', 'tidy: a delivery written down on another day is found by its transcript');
  ok(cmp.twins.find((t) => t.old.id === 'ow3')?.kept.id === 'nw3', 'tidy: a work is found by its ISBN, hyphens or not');
  eq(new Set(cmp.twins.map((t) => t.kept.id)).size, 22, 'tidy: every kept entry is the twin of one old entry only');
  const t1 = cmp.twins.find((t) => t.old.id === 'ot1');
  const w2 = cmp.twins.find((t) => t.old.id === 'ow2');
  eq(t1.only, ['summary'], 'tidy: the field only the old twin has is offered');
  ok(w2.only.includes('publisher') && !w2.only.includes('title'), 'tidy: a field both have is not offered');
  ok(cmp.twins.every((t) => !t.only.some((f) => f.startsWith('_'))), 'tidy: marks of the app are never offered');
  const pairs = cmp.twins.map((t) => ({ from: t.old.id, to: t.kept.id }));
  /* two taken over, as chosen — nothing chosen in advance */
  const t1After = T.keptAfter(t1, ['summary'], pairs, true);
  const w2After = T.keptAfter(w2, ['publisher'], pairs, true);
  ok(t1After.summary === 'Only the old one says this.' && w2After.publisher === 'Made-up Press', 'tidy: two fields taken over into the kept twins');
  ok(t1After._aliases.includes('old-text-1'), 'tidy: the kept twin learns the old lasting name (citations by name still find it)');
  /* links redirected everywhere, except in what goes anyway */
  const removing = new Set(cmp.twins.map((t) => t.old.id));
  const plan = T.redirectPlan([O, N, P], pairs, removing);
  eq(plan.map((r) => r.entry.id).sort(), ['ox1', 'p1', 'p2'], 'tidy: the entries that name old twins are rewritten (mine and the ones only here)');
  const allAfter = JSON.stringify(plan.map((r) => r.data));
  ok(!/\bo[tdw]\d\b/.test(allAfter) && allAfter.includes('nt3') && allAfter.includes('nw5') && allAfter.includes('nt2'), 'tidy: after it no link names an old twin');
  /* outwards only what a move carries */
  const outward = T.mayTakeOver({ id: 'q', kind: 'text', data: { summary: 's', questions: [{ q: 'x' }] } }, ['summary', 'questions'], true);
  eq([outward.go, outward.stay], [['summary'], ['questions']], 'tidy: into a collection more people read only what moving outwards carries');
  eq(T.mayTakeOver({ id: 'q', kind: 'text', data: { questions: [{ q: 'x' }] } }, ['questions'], false).go, ['questions'], 'tidy: inwards everything chosen');
  /* the end: twins removed, the two only-here moved — the old collection holds only its record */
  const left = old.filter((e) => !removing.has(e.id) && e.id !== 'ox1' && e.id !== 'ox2');
  ok(T.emptyButBookkeeping(left, 0) && !T.emptyButBookkeeping(left, 3), 'tidy: empty but its own record → it may be deleted (never with parts of texts left)');
  ok(T.areaHoldsNothing({ members: 3, roles: 2, libraries: 0, pages: 0 }) && !T.areaHoldsNothing({ members: 3, calendars: 1 }), 'tidy: the area goes too only when it holds nothing but its people');
}

/* -- size: 1,700 entries, 250 recordings, ten circles --------------------------------------------------------------------- */
{
  const { T } = X;
  const circles = Array.from({ length: 10 }, (_, i) => ({ libraryId: `c${i}`, entries: [] }));
  for (let i = 0; i < 1700; i += 1) {
    const c = circles[i % 10];
    const kind = i < 250 ? 'work' : i % 2 === 0 ? 'text' : 'delivery';
    c.entries.push({ id: `e${i}`, kind, data: kind === 'work' ? { title: `Recording ${i}`, workType: 'recording', tracks: [{ file: { file: `f${i}`, name: 'a.mp3' } }] } : kind === 'text' ? { title: `Text ${i}`, date: `2020-01-${String(i % 28 + 1).padStart(2, '0')}`, occasion: `o${i}` } : { texts: [`e${i - 1}`], date: '2020-02-01', occasion: `o${i - 1}`, transcript: `A made-up transcript that is long enough to count, number ${i}.` } });
  }
  for (let i = 1; i < 10; i += 1) circles[i].entries.push({ id: `s${i}`, kind: C.CIRCLE_KIND, data: { wider: [`c${i - 1}`] } });
  const st = circles.map((c) => ({ libraryId: c.libraryId, all: () => c.entries }));
  const t0 = performance.now();
  const sets = C.setsOfStores(st);
  const t1 = performance.now();
  const cmp = T.compareCollections(circles[9], circles.slice(0, 9));
  const t2 = performance.now();
  ok(sets.setOf('c9').length === 10, 'size: ten circles in one set');
  ok(cmp.twins.length === 0 && cmp.onlyHere.length === 170, 'size: a comparison of one circle with nine others');
  console.log(`size: sets over 10 circles / 1,700 entries ${(t1 - t0).toFixed(1)} ms; comparing 170 with 1,530 ${(t2 - t1).toFixed(1)} ms`);
  ok(t1 - t0 < 200 && t2 - t1 < 500, 'size: both well under a frame budget on this machine');
  /* a page of one thing in the widest circle: its additions in the nine narrower ones (one addition each, 1,700 entries around) */
  for (let i = 1; i < 10; i += 1) circles[i].entries.push({ id: `a${i}`, kind: A.ADDITION_KIND, data: { of: 'e0', note: 'x' } });
  const t3 = performance.now();
  let found = 0;
  for (let n = 0; n < 100; n += 1) found = A.additionsTo('e0', st.slice(1)).length;
  const t4 = performance.now();
  eq(found, 9, 'size: the additions of nine circles found for one thing');
  console.log(`size: additions of one thing over nine circles ${((t4 - t3) / 100).toFixed(2)} ms per page draw`);
}

/* -- a group template with four circles ------------------------------------------------------------------------------------ */
{
  const { BC } = X;
  const { readFile } = await import('node:fs/promises');
  const doc = JSON.parse(await readFile('../templates/communities/group-four-circles.json', 'utf8'));
  const read = X.readCommunity(doc);
  ok('doc' in read, 'template: the made-up four-circle template is a community document');
  const bp = read.doc.blueprints[0];
  eq(bp.circles.map((c) => c.key), ['everyone', 'participants', 'animators', 'priests'], 'template: four circles read from the blueprint');
  eq(read.warnings.filter((w) => w.includes('circle') || w.includes('Circle')), [], 'template: no warning about its circles');
  const homes = BC.circleHomes(bp.circles, bp.positions);
  eq([...homes.entries()].map(([k, h]) => [k, h.area, h.positions ?? []]), [['everyone', 'public', []], ['participants', 'group', []], ['animators', 'own', ['animators']], ['priests', 'own', ['priests']]], 'template: one area per set of readers — public, the group, one each for animators and priests');
  ok(BC.circleWord(bp.circles[2], 'de') === 'Animateure' && BC.circleWord(bp.circles[2], 'pl') === 'Animatorzy', 'template: words in three languages');
  const w = [];
  const bad = BC.readBlueprintCircles([
    { key: 'a', reads: ['x'] },
    { key: 'b', reads: ['priests'], belongsTo: ['c'] },
    { key: 'c', reads: ['animators'], belongsTo: [] },
    { key: 'd', reads: ['priests'], belongsTo: ['e'] }, { key: 'e', reads: ['priests'], belongsTo: ['d'] },
    { key: 'f', kind: 'books', reads: 'everyone', belongsTo: ['c'] }
  ], ['priests', 'animators'], 'T', w);
  ok(!bad.some((c) => c.key === 'a') && w.some((m) => m.includes('"a"') || m.includes('„a”')), 'template: a circle naming an unknown position is left out');
  eq(bad.find((c) => c.key === 'b').belongsTo, [], 'template: a narrower circle whose readers would not read the wider one loses that line');
  ok(bad.find((c) => c.key === 'd').belongsTo.length + bad.find((c) => c.key === 'e').belongsTo.length === 1, 'template: a ring is cut at the line closing it');
  eq(bad.find((c) => c.key === 'f').belongsTo, [], 'template: circles of different kinds never belong together');
  ok(w.length >= 4, 'template: every line left out is said');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-circles-check: ${checks} checks passed`);
