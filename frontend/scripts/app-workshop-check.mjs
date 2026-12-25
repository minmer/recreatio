/**
 * 2026-12-25 — THE WORKSHOP (common goal, Library & Scriptorium package 7), without a browser and without the service: a made-up
 * Scriptorium (a next sermon, a running series, a book, a musical, finished sermons, open points, proposed corrections), the
 * model of the workshop (`scriptorium/workshop/workshopModel.ts`), the shelf beside it, and the bar „Gotowe" / „Nowa wersja"
 * drawn by React on the server.
 *
 *   W toku        the next sermon first, then the last worked on; finished things are not here
 *   the desk      Zdecyduj (open points), Odsłuchaj (with a moment), Zatwierdź sprostowania (proposed corrections); an answer
 *                 takes the point off the list, so the next one follows
 *   Gotowe        the text leaves „W toku" and stands on the shelf under the same id; a new version: the shelf still shows the
 *                 old one; „Gotowe" on the draft writes it over the original (id and key kept, links follow), the draft goes
 *   neither       every text and series is either on the shelf or in the workshop, never in both, never in neither
 *
 *   node scripts/app-workshop-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-workshop-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as W from '${app}scriptorium/workshop/workshopModel';
export { FinishBar } from '${app}scriptorium/workshop/FinishBar';
export { shelfPart } from '${app}library/shelf/shelfModel';
export { isFinished } from '${app}library/finished';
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
const { W } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- A made-up Scriptorium ------------------------------------------------------------------------------------------------------- */
const LIB = 'lib-w';
let list = [];
const store = {
  libraryId: LIB, revision: 1, loaded: true, areaId: 'area',
  all: () => list, own: (id) => list.find((e) => e.id === id), readable: () => list,
  get: (id) => list.find((e) => e.id === id), byKey: (k) => list.find((e) => e.key === k.replace(/^@/, '')),
  ofKind: (k) => list.filter((e) => e.kind === k), backlinks: (id) => list.filter((e) => e.id !== id && JSON.stringify(e.data).includes(id)),
  title: (e) => X.entryTitle(e, store), subscribe: () => () => undefined, texts: () => []
};
/** Save like a store: an id replaces, no id makes one, `remove` takes away. */
let made = 0;
const saveAll = (inputs, remove = []) => {
  const out = [];
  for (const i of inputs) {
    const id = i.id ?? `new-${++made}`;
    const was = list.find((e) => e.id === id);
    const e = { id, kind: i.kind, ...(i.key === undefined ? {} : { key: i.key }), data: i.data, updatedAt: '2026-12-25T12:00:00Z' };
    list = was === undefined ? [...list, e] : list.map((x) => (x.id === id ? e : x));
    out.push(e);
  }
  list = list.filter((e) => !remove.includes(e.id));
  return out;
};
const at = (day) => `2026-12-${day}T10:00:00Z`;
list = [
  /* finished: preached, with a delivery and a recording */
  { id: 'T-OLD', kind: 'text', key: 'kazanie-stare', data: { title: 'O ołtarzu', status: 'final', kinds: ['homily'], date: '2025-01-01' }, updatedAt: at('01') },
  { id: 'D-OLD', kind: 'delivery', data: { texts: ['T-OLD'], date: '2025-01-01', audio: 'x.mp3', corrections: [{ id: 'c1', at: '1:05', was: 'oltarz', right: 'ołtarz', proposed: 'yes' }, { id: 'c2', was: 'a', right: 'b' }], questions: [{ id: 'q1', text: 'Czy to 2025?', at: '2:00' }] }, updatedAt: at('02') },
  /* in the making */
  { id: 'T-NEXT', kind: 'text', data: { title: 'Na Nowy Rok', status: 'draft', date: '2027-01-01', questions: [{ id: 'q1', text: 'Który psalm?' }, { id: 'q2', text: 'Już wiem', answer: 'Ps 67' }] }, updatedAt: at('03') },
  { id: 'T-IDEA', kind: 'text', data: { title: 'Pomysł', status: 'idea' }, updatedAt: at('20') },
  { id: 'P-BOOK', kind: 'project', data: { title: 'Książka', projectType: 'book', status: 'writing' }, updatedAt: at('05') },
  { id: 'T-CH1', kind: 'text', data: { title: 'Rozdział 1', status: 'draft', project: ['P-BOOK'] }, updatedAt: at('22') },
  { id: 'P-MUS', kind: 'project', data: { title: 'Musical', projectType: 'musical', status: 'writing' }, updatedAt: at('10') },
  { id: 'P-SER', kind: 'project', data: { title: 'Roraty', projectType: 'roraty', status: 'writing' }, updatedAt: at('11') },
  { id: 'N-SER', kind: 'node', data: { project: ['P-SER'], title: 'Dzień 1', order: 1, text: 'T-SER1' }, updatedAt: at('12') },
  { id: 'T-SER1', kind: 'text', data: { title: 'Roraty 1', status: 'draft', kinds: ['homily'] }, updatedAt: at('15') },
  { id: 'P-IDX', kind: 'project', data: { title: 'Moje pytania', projectType: 'index' }, updatedAt: at('01') }
];
const TODAY = '2026-12-25';

/* -- W toku ---------------------------------------------------------------------------------------------------------------------- */
{
  const rows = W.inProgress(store, TODAY);
  const idsOf = rows.map((r) => r.entry.id);
  eq(rows[0].entry.id, 'T-NEXT', 'the next sermon stands first');
  eq(rows[0].kind, 'next', 'and says so');
  ok(!idsOf.includes('T-OLD'), 'a finished sermon is not in the workshop');
  ok(!idsOf.includes('P-IDX'), 'an index is never in the making');
  ok(!idsOf.includes('T-CH1') && idsOf.includes('P-BOOK'), 'a chapter is reached through its book');
  ok(!idsOf.includes('T-SER1') && idsOf.includes('P-SER'), 'a sermon of a running series is reached through the series');
  eq(rows.find((r) => r.entry.id === 'P-SER').kind, 'series', 'a series');
  eq(rows.find((r) => r.entry.id === 'P-MUS').kind, 'musical', 'the musical');
  eq(rows.find((r) => r.entry.id === 'P-BOOK').kind, 'book', 'a book');
  eq(rows.find((r) => r.entry.id === 'P-BOOK').lastAt, at('22'), 'a book was last worked on when a chapter was');
  eq(idsOf.slice(1), ['P-BOOK', 'T-IDEA', 'P-SER', 'P-MUS'], 'then the last worked on first');
}

/* -- The desk -------------------------------------------------------------------------------------------------------------------- */
{
  let d = W.deskLists(store);
  eq(d.decide.map((p) => `${p.entry.id}:${p.id}`).sort(), ['D-OLD:q1', 'T-NEXT:q1'], 'Zdecyduj: the open points, answered ones left out');
  eq(d.listen.map((p) => [p.entry.id, p.at]), [['D-OLD', 120]], 'Odsłuchaj: only the points with a moment, in seconds');
  eq(d.corrections.map((c) => [c.id, c.at]), [['c1', 65]], 'Zatwierdź sprostowania: only proposed corrections');
  eq(W.placeOf(store.get('D-OLD'), store), { text: 'T-OLD', delivery: 'D-OLD' }, 'a point of a delivery opens on its text with that recording');
  eq(W.placeOf(store.get('T-OLD'), store).delivery, 'D-OLD', 'a point of a text plays its newest recording');
  const first = d.decide.find((p) => p.entry.id === 'T-NEXT');
  saveAll([{ id: 'T-NEXT', kind: 'text', data: { ...store.get('T-NEXT').data, ...W.answerPatch(store.get('T-NEXT').data, first.id, 'Ps 98') } }]);
  d = W.deskLists(store);
  eq(d.decide.map((p) => p.entry.id), ['D-OLD'], 'after an answer the next one follows');
  eq(store.get('T-NEXT').data.questions[0], { id: 'q1', text: 'Który psalm?', answer: 'Ps 98', done: 'yes' }, 'the answer is stored with the point');
  const D = store.get('D-OLD');
  const taken = W.correctionPatch(D.data, 'c1', true).corrections;
  eq(taken.map((c) => [c.id, c.proposed ?? '']), [['c1', ''], ['c2', '']], 'approving a correction takes its mark away');
  eq(W.correctionPatch(D.data, 'c1', false).corrections.map((c) => c.id), ['c2'], 'refusing it takes the correction away');
  saveAll([{ id: 'D-OLD', kind: 'delivery', data: { ...D.data, corrections: taken } }]);
  eq(W.deskLists(store).corrections.length, 0, 'nothing left to approve');
}

/* -- Gotowe, Nowa wersja, the shelf beside -------------------------------------------------------------------------------------- */
const shelfIds = () => X.shelfPart(store, { libraryId: LIB, name: 'S' }, () => null).finished.map((i) => i.id);
const workshopIds = () => W.inProgress(store, TODAY).map((r) => r.entry.id);
{
  ok(W.mayFinish(store.get('T-NEXT')), 'a draft text may be finished');
  ok(!W.mayFinish(store.get('P-IDX')), 'an index needs no „Gotowe"');
  ok(!W.mayRevise(store.get('T-NEXT'), store), 'nothing unfinished gets a new version');
  ok(W.mayRevise(store.get('T-OLD'), store), 'a finished text may get a new version');

  /* Gotowe on a text in the making */
  const plan = W.finishPlan(store.get('T-NEXT'), undefined, store);
  eq(plan.drop, null, 'a plain „Gotowe" drops nothing');
  eq(plan.save[0].data.status, 'final', 'it sets the status that says finished');
  saveAll(plan.save);
  ok(!workshopIds().includes('T-NEXT'), 'after „Gotowe" it is gone from „W toku"');
  ok(shelfIds().includes('T-NEXT'), 'and stands on the shelf, under the same id');

  /* Nowa wersja of a finished, preached sermon */
  const input = W.newVersionInput(store.get('T-OLD'));
  eq(input.data.revises, 'T-OLD', 'a new version is a draft with `revises`');
  ok(input.key === undefined && input.id === undefined, 'with no id and no key of its own');
  const [draft] = saveAll([{ ...input, data: { ...input.data, title: 'O ołtarzu (nowe)' } }]);
  eq(W.draftOf('T-OLD', list)?.id, draft.id, 'the draft is found again, not made twice');
  ok(shelfIds().includes('T-OLD') && !shelfIds().includes(draft.id), 'the shelf still shows the old one');
  eq(X.shelfPart(store, { libraryId: LIB, name: 'S' }, () => null).finished.find((i) => i.id === 'T-OLD').title, 'O ołtarzu', 'with its old words');
  ok(workshopIds().includes(draft.id), 'the draft lies in the workshop');
  eq(W.inProgress(store, TODAY).find((r) => r.entry.id === draft.id).kind, 'draft', 'as a new version');
  /* a delivery made on the draft follows it to the original */
  saveAll([{ id: 'D-NEW', kind: 'delivery', data: { texts: [draft.id], date: '2026-12-24' } }]);

  /* Gotowe on the draft writes it over the original */
  const over = W.finishPlan(store.get(draft.id), store.get('T-OLD'), store);
  eq(over.id, 'T-OLD', 'the result keeps the original id');
  eq(over.drop, draft.id, 'the draft goes');
  eq(over.save[0].key, 'kazanie-stare', 'and the original keeps its name');
  ok(!('revises' in over.save[0].data), 'no `revises` on the original');
  eq(over.save.find((s) => s.id === 'D-NEW')?.data.texts, ['T-OLD'], 'what named the draft names the original');
  saveAll(over.save, [over.drop]);
  ok(store.get(draft.id) === undefined, 'the draft is gone');
  eq(store.get('T-OLD').data.title, 'O ołtarzu (nowe)', 'the shelf now shows the new words');
  ok(shelfIds().includes('T-OLD'), 'under the same id');
  eq(store.backlinks('T-OLD').filter((e) => e.kind === 'delivery').map((e) => e.id).sort(), ['D-NEW', 'D-OLD'], 'with all its links');
}

/* -- Nothing from neither ------------------------------------------------------------------------------------------------------- */
{
  const shelf = new Set(shelfIds());
  const series = new Set(X.shelfPart(store, { libraryId: LIB, name: 'S' }, () => null).structures.filter((m) => X.isFinished(m.project, store)).map((m) => m.project.id));
  const work = new Set(workshopIds());
  const underWork = (e) => (e.data.project ?? []).some((p) => work.has(p)) || list.some((n) => n.kind === 'node' && n.data.text === e.id && (n.data.project ?? []).some((p) => work.has(p)));
  for (const e of list) {
    if (e.kind === 'text') {
      const onShelf = shelf.has(e.id);
      const inWork = work.has(e.id) || underWork(e);
      ok(onShelf !== inWork || (onShelf && underWork(e)), `${e.id}: on the shelf or in the workshop`);
    }
    if (e.kind === 'project' && e.data.projectType !== 'index') ok(work.has(e.id) !== series.has(e.id) || !['roraty', 'retreat', 'series'].includes(e.data.projectType), `${e.id}: a series is either running or finished`);
  }
}

/* -- The bar, drawn -------------------------------------------------------------------------------------------------------------- */
{
  const draw = (e) => X.renderToStaticMarkup(X.createElement(X.FinishBar, { ring: null, store, library: { libraryId: LIB, writes: true }, entry: e }));
  saveAll([{ id: 'T-DRAFT', kind: 'text', data: { title: 'Szkic', status: 'draft' } }]);
  const open = draw(store.get('T-DRAFT'));
  ok(open.includes('data-finish-ask') && !open.includes('data-finish-revise'), 'in the making: „Gotowe", no new version');
  const done = draw(store.get('T-OLD'));
  ok(!done.includes('data-finish-ask') && done.includes('data-finish-revise'), 'finished: „Nowa wersja", no „Gotowe"');
  ok(done.includes('data-finish-state="finished"'), 'and says it stands on the shelf');
  ok((open.match(/class="wk-btn"/g) ?? []).length <= 1 && (done.match(/class="wk-btn"/g) ?? []).length <= 1, 'at most one filled button');
  eq(X.renderToStaticMarkup(X.createElement(X.FinishBar, { ring: null, store, library: { libraryId: LIB, writes: false }, entry: store.get('T-DRAFT') })), '', 'a reader sees no bar');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-workshop-check: ${checks} checks passed`);
