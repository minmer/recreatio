/**
 * 2026-12-23 — TAFLA, THE BOARD'S HOST (`scriptorium/sermons/board/taflaModel.ts`, `TaflaView.tsx`, `StructureBoard.tsx`), without
 * a browser and without the service, on the owner's case of 7 June 2026 (`templates/sermons/tafla-2026-06-07.json`) and on
 * `templates/sermons/roraty.json`:
 *
 *   notes → plan   every kind: add (new point after its point, in its group), unsaid (a point), unclear (appended), image
 *                  (replaced), order (moved after `after`, regrouped), slip (never); without what a change needs: only marked;
 *                  acting checks the note (`proposed` goes); undo gives plan, notes and groups back exactly
 *   pins           merged into the board key by key (groups and links stay), taken away, placed on the square board of a phone
 *   recording      the point spoken (and the station) at a few moments of both deliveries, before the first point nothing
 *   readers        the board drawn for a reader (server rendering of TaflaView) has no notes, no layer, no editing tools;
 *                  the author's has the layer button
 *   structure      roraty has a board; an empty structure says so in one line
 *
 *   node scripts/app-sermon-board-check.mjs [--verbose]
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const verbose = process.argv.includes('--verbose');
const workspace = await mkdtemp(join(tmpdir(), 'app-sermon-board-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as TM from '${app}scriptorium/sermons/board/taflaModel';
export * as BS from '${app}scriptorium/sermons/board/boardScene';
export { hasStructureBoard } from '${app}scriptorium/sermons/board/structureModel';
export { TaflaView } from '${app}scriptorium/sermons/board/TaflaView';
export { StructureBoard } from '${app}scriptorium/sermons/board/StructureBoard';
export { notesOf, readBoard } from '${app}scriptorium/sermons/boardData';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
export { entryTitle } from '${app}library/libraryKinds';
export { planOf } from '${app}scriptorium/sermon';
export { readWork } from '${app}scriptorium/work/workModel';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' },
  loader: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { TM, BS } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- a store in memory (as app-sermon-scene-check.mjs) ---------------------------------------------------------------------- */
function storeOf(libraryId) {
  const list = [];
  const s = {
    libraryId, revision: 1, loaded: true, areaId: 'area', list,
    all: () => list, own: (id) => list.find((e) => e.id === id), ownByKey: (k) => list.find((e) => e.key === k),
    get: (id) => list.find((e) => e.id === id), byKey: (k) => { const key = k.replace(/^@/, ''); return list.find((e) => e.key === key); },
    ofKind: (k) => list.filter((e) => e.kind === k), backlinks: (id) => list.filter((e) => JSON.stringify(e.data).includes(id) && e.id !== id),
    title: (e) => X.entryTitle(e, s), subscribe: () => () => undefined, openFile: async () => null, texts: () => [],
    put: (inputs) => {
      for (const x of inputs) {
        const was = list.find((e) => e.id === x.id);
        const data = Object.fromEntries(Object.entries(x.data).filter(([, v]) => v !== undefined && v !== ''));
        if (was === undefined) list.push({ id: x.id ?? `n-${list.length}-${libraryId}`, kind: x.kind, ...(x.key === undefined ? {} : { key: x.key }), data, libraryId, updatedAt: '2026-12-01T10:00:00Z' });
        else list[list.indexOf(was)] = { ...was, data };
      }
      s.revision += 1;
      return s;
    }
  };
  return s;
}
const imported = async (file) => {
  const doc = JSON.parse(await readFile(join(process.cwd(), '..', 'templates', 'sermons', file), 'utf8'));
  const store = storeOf(`lib-${file}`);
  const plan = X.planScriptoriumImport(doc, store);
  ok(!('error' in plan), `${file}: the document plans`);
  store.put(plan.drafts);
  return store;
};

const store = await imported('tafla-2026-06-07.json');
const text = store.byKey('kazanie-2026-06-07');
const d1100 = store.list.find((e) => e.kind === 'delivery' && e.data.occasion === 'Msza 11.00');
const d1230 = store.list.find((e) => e.kind === 'delivery' && e.data.occasion === 'Msza 12.30');
ok(text !== undefined && d1100 !== undefined && d1230 !== undefined, 'the 7 June sermon and its two deliveries are there');
const data = text.data;
const ids = (d) => X.planOf(d).map((p) => p.id);
const pointOf = (d, id) => X.planOf(d).find((p) => p.id === id);
const groupOf = (d, id) => X.readBoard(d).groups.find((g) => g.points.includes(id));
const noteOf = (d, id) => X.notesOf(d).find((n) => n.id === id);
const withNote = (d, note) => ({ ...d, improve: [...d.improve, note] });

/* -- notes → plan changes -------------------------------------------------------------------------------------------------- */
eq(X.notesOf(data).length, 7, 'seven notes');
const kindsOf = Object.fromEntries(X.notesOf(data).map((n) => [n.id, TM.noteChangeOf(n, data)]));
eq(kindsOf, { i1: 'replace', i2: 'point', i3: 'point', i4: null, i5: null, i6: null, i7: null }, 'what "done" does per note of 7 June (i7: add without a sentence)');

/* add: i2 at z4 — after z4a, one level deeper, in group „Słowo" after z4a */
const add = TM.applyNote(data, 'i2', 'done');
eq([add.change, add.added], ['point', 'z4b'], 'add: a new point z4b');
const ia = ids(add.data);
eq(ia.slice(ia.indexOf('z4'), ia.indexOf('z4') + 3), ['z4', 'z4a', 'z4b'], 'add: after the points under z4');
eq(pointOf(add.data, 'z4b').depth, 1, 'add: one level under z4');
eq(pointOf(add.data, 'z4b').text, noteOf(data, 'i2').sentence, 'add: the sentence is the point');
eq(groupOf(add.data, 'z4b').points, ['z4', 'z4a', 'z4b'], 'add: joins z4\'s group, after z4a');
eq(noteOf(add.data, 'i2').state, 'done', 'add: the note is done');
eq(TM.undoNote(add.data, data, add, 'i2'), data, 'add: undo gives everything back');

/* unsaid: i3 at z10 (no after) — a point under z10 with the note's words */
const uns = TM.applyNote(data, 'i3', 'done');
eq([uns.change, uns.added, pointOf(uns.data, 'z10a')?.depth], ['point', 'z10a', 1], 'unsaid: a new point under z10');
eq(pointOf(uns.data, 'z10a').text, noteOf(data, 'i3').text.replace(/\s+/g, ' ').trim(), 'unsaid: the note\'s words are the point');
eq(groupOf(uns.data, 'z10a').id, 'g5', 'unsaid: in „Decyzja"');
/* unsaid with `after`: a sibling of `after` */
const unsAfter = TM.applyNote(withNote(data, { id: 'x1', kind: 'unsaid', point: 'z3', after: 'z3a', text: 'Kim byli męczennicy', sentence: 'Byli salezjanami z Polski.', state: 'open' }), 'x1', 'done');
eq([pointOf(unsAfter.data, unsAfter.added).depth, ids(unsAfter.data)[ids(unsAfter.data).indexOf('z3a') + 1]], [1, 'z3b'], 'unsaid with after: beside z3a, right after it');

/* unclear: i6 has no sentence → only done; with a sentence → appended */
const unc0 = TM.applyNote(data, 'i6', 'done');
eq([unc0.change, X.planOf(unc0.data)], [null, X.planOf(data)], 'unclear without a sentence: the plan stays');
const unc = TM.applyNote(withNote(data, { id: 'x2', kind: 'unclear', point: 'z3', text: '…', sentence: 'To byli salezjanie.', state: 'open' }), 'x2', 'done');
eq([unc.change, pointOf(unc.data, 'z3').text], ['append', 'Świadkowie, którzy byli ze złota To byli salezjanie.'], 'unclear: the sentence appended');

/* image: i1 at z8 → the words replaced */
const img = TM.applyNote(data, 'i1', 'done');
eq([img.change, pointOf(img.data, 'z8').text, pointOf(img.data, 'z8').short], ['replace', noteOf(data, 'i1').sentence, 'Powrót do kielicha'], 'image: the words replaced, the short label kept');
eq(TM.undoNote(img.data, data, img, 'i1'), data, 'image: undo');

/* order: i4 has no `after` → only done; with after z5: z2a moves after z5a on z5's level and into „Ćwiczenie" */
const ord0 = TM.applyNote(data, 'i4', 'done');
eq(ord0.change, null, 'order without after: only marked');
const withOrder = withNote(data, { id: 'x3', kind: 'order', point: 'z2a', after: 'z5', text: '…', state: 'open', proposed: 'yes' });
eq(TM.noteChangeOf(noteOf(withOrder, 'x3'), withOrder), 'move', 'order with after: a move');
const ord = TM.applyNote(withOrder, 'x3', 'done');
const io = ids(ord.data);
eq(io.slice(io.indexOf('z5'), io.indexOf('z5') + 3), ['z5', 'z5a', 'z2a'], 'order: z2a after z5 and its points');
eq(pointOf(ord.data, 'z2a').depth, 0, 'order: on z5\'s level');
eq([groupOf(ord.data, 'z2a').id, groupOf(ord.data, 'z2a').points.indexOf('z2a')], ['g4', 2], 'order: in „Ćwiczenie" after z5a');
ok(!groupOf(ord.data, 'z2a').points.includes('z1') && !X.readBoard(ord.data).groups[0].points.includes('z2a'), 'order: out of „Obraz"');
ok(ord.data.improve.find((n) => n.id === 'x3').proposed === undefined, 'acting on a proposed note checks it');
eq(TM.undoNote(ord.data, withOrder, ord, 'x3'), withOrder, 'order: undo gives plan, groups and notes back');
/* order into its own subtree: no move */
const own = withNote(data, { id: 'x4', kind: 'order', point: 'z1', after: 'z1a', text: '…', state: 'open' });
eq(TM.noteChangeOf(noteOf(own, 'x4'), own), null, 'order after a point under itself: no move');

/* slip never changes the plan; drop and reopen */
const slip = TM.applyNote(data, 'i5', 'done');
eq([slip.change, X.planOf(slip.data)], [null, X.planOf(data)], 'slip: the plan stays');
const drop = TM.applyNote(data, 'i2', 'dropped');
eq([drop.change, noteOf(drop.data, 'i2').state, X.planOf(drop.data)], [null, 'dropped', X.planOf(data)], 'dropped: only the state');
eq(noteOf(TM.applyNote(drop.data, 'i2', 'open').data, 'i2').state, 'open', 'opened again');
const onlyDone = TM.applyNote(data, 'i2', 'done', false);
eq([onlyDone.change, X.planOf(onlyDone.data)], [null, X.planOf(data)], '"only done": the plan stays');
/* undo after something else changed meanwhile (pins): the pins stay */
const later = TM.withPins(add.data, { z1: { x: 100, y: 120 } });
const undone = TM.undoNote(later, data, add, 'i2');
eq([X.planOf(undone), X.readBoard(undone).groups, X.readBoard(undone).pins.z1], [X.planOf(data), X.readBoard(data).groups, { x: 100, y: 120 }], 'undo keeps what changed since');
/* two notes acted on, then „Cofnij" of the FIRST: only its own change goes back, the second stays */
const first = TM.applyNote(data, 'i1', 'done');                 /* z8's words replaced */
const second = TM.applyNote(first.data, 'i2', 'done');          /* z4b added */
const back1 = TM.undoNote(second.data, data, first, 'i1');
eq([pointOf(back1, 'z8').text, noteOf(back1, 'i1').state], [pointOf(data, 'z8').text, 'open'], 'undo of i1 after i2: z8 and i1 back');
eq([pointOf(back1, 'z4b')?.text, noteOf(back1, 'i2').state, groupOf(back1, 'z4b')?.id], [noteOf(data, 'i2').sentence, 'done', 'g3'], '… and i2\'s point and state stay');
const back2 = TM.undoNote(second.data, first.data, second, 'i2');
eq([pointOf(back2, 'z4b'), groupOf(back2, 'z4a').points, noteOf(back2, 'i2').state, pointOf(back2, 'z8').text], [undefined, ['z4', 'z4a'], 'open', noteOf(data, 'i1').sentence], 'undo of i2 after i1: only z4b goes');
/* the words edited since: no undo of the replacement (the caller says so) */
const edited = { ...second.data, plan: second.data.plan.map((p) => (p.id === 'z8' ? { ...p, text: 'Nowe słowa' } : p)) };
eq(TM.undoNote(edited, data, first, 'i1'), null, 'replaced words edited since: undo refused');
/* a move undone only while the plan is as the move left it */
const ordThen = TM.applyNote(ord.data, 'i2', 'done');
eq(TM.undoNote(ordThen.data, withOrder, ord, 'x3'), null, 'a move after which the plan changed: undo refused');
/* a point of a building block: words are never changed from the sermon */
const blockNote = { id: 'b', kind: 'image', point: 'z5/t2', text: '', sentence: 'x', after: '', delivery: '', at: '', state: 'open', public: false, proposed: false };
eq(TM.noteChangeOf(blockNote, data), null, 'image on a block point: no change (z5 is no include here, nor is the point own)');
eq(TM.nextPointId('z4', (id) => ['z4a'].includes(id)), 'z4b', 'new ids beside their anchor');

/* new notes, public */
const added = TM.addNote(data, { kind: 'add', point: 'z9', text: 'Brakuje', sentence: 'Zdanie.' });
eq(X.notesOf(added).at(-1), { id: 'i8', kind: 'add', point: 'z9', after: '', text: 'Brakuje', sentence: 'Zdanie.', delivery: '', at: '', state: 'open', public: false, proposed: false }, 'a new note: private, open');
eq(noteOf(TM.notePublic(data, 'i3', true), 'i3').public, true, 'a note made public');

/* -- pins -------------------------------------------------------------------------------------------------------------------- */
const p1 = TM.withPins(data, { z1: { x: 10, y: 20 } });
const p2 = TM.withPins(p1, { g2: { x: 300, y: 40 } });
eq(X.readBoard(p2).pins, { z1: { x: 10, y: 20 }, g2: { x: 300, y: 40 } }, 'pins merged key by key');
eq([X.readBoard(p2).groups, X.readBoard(p2).links, X.readBoard(p2).core], [X.readBoard(data).groups, X.readBoard(data).links, X.readBoard(data).core], 'groups, links and core stay');
eq(X.readBoard(TM.withPins(p2, null)).pins, {}, 'pins taken away');
eq(X.readBoard(TM.withPins(p2, null)).groups.length, 5, '… and the groups stay');
eq(TM.withPins({ title: 'x' }, { z1: { x: 1, y: 2 } }).board, { pins: { z1: { x: 1, y: 2 } } }, 'a text without a board gets one with pins');
eq(TM.pinsIn(TM.PHONE, { a: { x: 800, y: 500 }, b: { x: 1600, y: 0 } }), { a: { x: 500, y: 500 }, b: { x: 1000, y: 0 } }, 'pins placed on the square board of a phone');
const pinnedScene = BS.sermonScene({ ...text, data: p1 }, store, { deliveries: [d1100, d1230] });
const zThing = pinnedScene.doc.world.things.find((th) => th.id === pinnedScene.thingOf.z1);
eq([zThing.x, zThing.y], [10, 20], 'a stored pin stands on the board');
eq(TM.placeFreeIdentity(pinnedScene, 0), TM.placeFreeIdentity(BS.sermonScene({ ...text, data: p2 }, store, { deliveries: [d1100, d1230] }), 0), 'moving cards keeps the board\'s identity');
ok(TM.placeFreeIdentity(pinnedScene, 0) !== TM.placeFreeIdentity(pinnedScene, 1), '… a new layout changes it');

/* -- the recording ------------------------------------------------------------------------------------------------------------ */
const scene = BS.sermonScene(text, store, { deliveries: [d1100, d1230] });
const at = (d, s) => { const f = TM.followAt(scene, d, s); return f === null ? null : [f.point, f.index]; };
const secs = (mmss) => { const [m, s] = mmss.split(':').map(Number); return m * 60 + s; };
eq(at(d1100, secs('0:10')), null, '11.00 before the first point: nothing');
eq(at(d1100, secs('0:20')), ['z1', 0], '11.00 0:20: z1');
eq(at(d1100, secs('4:50')), ['z5a', 8], '11.00 4:50: z5a');
eq(at(d1100, secs('5:30')), ['z7', 9], '11.00 5:30: z7 (z6 was left out)');
eq(at(d1100, secs('6:30')), ['z2a', 11], '11.00 6:30: z2a, late');
eq(at(d1230, secs('2:00')), ['z2a', 3], '12.30 2:00: z2a in its place');
eq(at(d1230, secs('5:45')), ['z4', 11], '12.30 5:45: Ozeasz after the exercise');
eq(at(d1230, secs('7:10')), ['z10', 14], '12.30 7:10: Matthew before the confession');
eq(TM.followAt(scene, d1230, secs('7:10')).way, BS.wayOf(scene, 'delivery', d1230.id).id, '… on the way of 12.30');
eq(TM.stationsOf(scene, d1100)[11].from, secs('6:23'), 'station 12 of 11.00 starts at 6:23');

/* -- the notes as a way, filtered ------------------------------------------------------------------------------------------ */
const only = TM.sceneText(text, { kinds: new Set(['add']), closed: false, notesWay: 'Notatki' });
eq(X.notesOf(only.data).map((n) => n.id), ['i2', 'i7'], 'filter by kind');
const notesScene = BS.sermonScene(only, store, { deliveries: [d1100, d1230], notes: 'open', ownNotes: true });
ok(BS.wayOf(BS.sermonScene(only, store, { deliveries: [d1100, d1230], notes: 'open' }), 'own', TM.NOTES_WAY)?.points.length !== 2, 'readers see no private note on the board');
eq(BS.wayOf(notesScene, 'own', TM.NOTES_WAY)?.points, ['note:i2', 'note:i7'], 'a way through the shown notes');
eq(X.readBoard(text.data).ways, [], '… never stored');

/* -- the Cogita entries of a point -------------------------------------------------------------------------------------------- */
store.put([{ id: 'cg-1', kind: 'concept', key: 'laska', data: { title: 'Łaska' } }]);
const ents = TM.pointEntries('[[Łaska|@laska]] przenika do [[głębi|@@inna:@glebia]]', store);
eq(ents.map((e) => [e.key, e.entry?.id ?? null]), [['laska', 'cg-1'], ['@@inna:@glebia', null]], 'the entries a point links to');

/* -- readers and the author ------------------------------------------------------------------------------------------------ */
const render = (author) => X.renderToStaticMarkup(X.createElement(X.TaflaView, { text, look: store, deliveries: [d1230, d1100], point: 'z4', onPoint: () => undefined, author, ...(author ? { save: async () => true } : {}) }));
const reader = render(false);
ok(!reader.includes('tf-note') && !reader.includes('Do poprawki') && !reader.includes('Nowa droga'), 'a reader sees no notes and no tools');
ok(reader.includes('Msza 11.00') && reader.includes('Msza 12.30') && reader.includes('Odtwórz'), 'a reader has the ways and play');
ok(reader.includes('data-board-panel="z4"') && reader.includes('pominięte') === false, 'the chosen point\'s panel (z4 said in both)');
const writer = render(true);
ok(writer.includes('Do poprawki (7)') && writer.includes('Nowa droga'), 'the author has the layer (7 open) and own ways');
ok(writer.includes('Bóg nie chce ofiary bez miłości'), 'the author sees z4\'s open note in the panel');
const z6 = X.renderToStaticMarkup(X.createElement(X.TaflaView, { text, look: store, deliveries: [d1230, d1100], point: 'z6', onPoint: () => undefined, author: false }));
ok(z6.includes('pominięte'), 'card z6: „pominięte" for 11.00');

/* -- the structure -------------------------------------------------------------------------------------------------------- */
const ror = await imported('roraty.json');
const model = X.readWork(ror.list.find((e) => e.kind === 'project'), ror);
ok(X.hasStructureBoard(model, ror), 'roraty has a board');
const empty = { ...model, roots: [], nodes: new Map() };
ok(!X.hasStructureBoard(empty, ror), 'an empty structure has none');
ok(X.renderToStaticMarkup(X.createElement(X.StructureBoard, { model: empty, look: ror, author: true, hrefOf: (id) => `#/${id}` })).includes('tf-structure-empty'), '… and says so');
const sBoard = X.renderToStaticMarkup(X.createElement(X.StructureBoard, { model, look: ror, author: false, hrefOf: (id) => `#/${id}` }));
ok(sBoard.includes('tf-structure') && !sBoard.includes('tf-structure-empty'), 'roraty\'s board is drawn');

await rm(workspace, { recursive: true, force: true });
console.log(`app-sermon-board-check: ${checks} checks passed${verbose ? '' : ''}`);
