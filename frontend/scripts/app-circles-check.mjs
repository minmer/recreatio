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

await rm(workspace, { recursive: true, force: true });
console.log(`app-circles-check: ${checks} checks passed`);
