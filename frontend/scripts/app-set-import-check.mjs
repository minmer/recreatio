/**
 * 2026-12-26 — ONE ZIP BRINGS IN THE WHOLE ARCHIVE (order „Before the archive comes in"). Made-up texts and bytes only, no browser, no
 * service: the collections lie in memory, files are counted, the service's rule about removed ids is kept.
 *
 *   one ZIP      a knowledge base, two circles, an addition, three files into two empty areas; links into the base work; again: no changes
 *   broken off   after the first file: the same ZIP goes on; one undo takes everything back, the files too; and it can come in again
 *   older        the set was imported without files, base and links: the same ZIP adds only what is missing
 *   whose file   a PDF named only in the narrower part does not hang at the project whose name it carries; a file nobody names is listed
 *   answers      a point answered and a correction taken in the addition stay so when the ZIP comes again
 *   the desk     a point and a correction of an addition stand on the desk and at their place on the page, with the same numbers as the
 *                preview; answered there; the wider entry changes only for the correction I let out, both in one save
 *   public       nothing private and nothing proposed lies in a public circle (nor is given to a visitor)
 *
 *   node scripts/app-set-import-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-set-import-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * as R from '${app}library/collectionSetRun';
export * as U from '${app}library/collectionSetUndo';
export * as F from '${app}library/collectionSetFiles';
export * as S from '${app}library/collectionSet';
export * as V from '${app}library/visitorSees';
export * as H from '${app}library/heldAside';
export * as W from '${app}scriptorium/workshop/workshopModel';
export * as A from '${app}library/additions';
export * as P from '${app}scriptorium/sermons/page/pageWork';
export * as Q from '${app}library/aiWait';
export { itemsFromLines } from '${app}library/AdditionEditor';
export { saveTogether } from '${app}library/libraryStore';
export { statementOf } from '${app}library/circles';
export { CogitaLibrary } from '${app}cogita/store';
export { zipStore } from '${app}phone/zipStore';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const { Q, R, U, F, S, V, H, W, A, P, itemsFromLines, saveTogether, statementOf, CogitaLibrary, zipStore } = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- Collections in memory, with files, and the service's rule: a removed id comes back only one version above ------------------------ */
let fileNo = 0;
class Shelf extends R.TrialStore {
  constructor(id, area, kind, beside) { super(id, area, kind, beside); this.files = new Map(); this.graves = new Map(); this.saves = 0; }
  async upload(file) {
    if (this.breakAt !== undefined && this.files.size >= this.breakAt) throw new Error('the network went away');
    const ref = { file: `00000000-0000-4000-8000-${String(++fileNo).padStart(12, '0')}`, type: 'document', name: file.name, library: this.libraryId };
    this.files.set(ref.file, await file.text());
    return ref;
  }
  async removeFiles(refs) { for (const r of refs) this.files.delete(r.file); }
  async saveAll(inputs, progress, remove = [], sent, options) {
    for (const i of inputs) if (this.graves.has(i.id)) { assert.equal(i.restoreVersion ?? this.returning.get(i.id) ?? 0, this.graves.get(i.id), `the service refuses ${i.kind} ${i.id}: a tombstone`); this.graves.delete(i.id); }
    for (const id of remove) this.graves.set(id, this.own(id).version + 1);
    this.saves += 1;
    return super.saveAll(inputs, progress, remove, sent, options);
  }
}
function place(publicAreas = []) {
  const made = new Map();
  const sources = () => [...made.values()];
  const host = {
    made,
    find: (circle, part) => made.get(`${circle}|${part}`)?.store ?? null,
    create: async (circle, part) => {
      const kind = S.PART_KIND[part];
      const store = new Shelf(`1000000${made.size}-0000-4000-8000-000000000000`, `area-${circle}`, kind, sources);
      made.set(`${circle}|${part}`, { store, kind, name: `${circle} ${part}` });
      if (part === 'knowledge') await new CogitaLibrary(store, true).saveSettings({ dailyGoal: 10 });
      return store;
    },
    around: sources,
    isPublic: (circle) => publicAreas.includes(circle),
    uploadMedium: async (lib, file) => ({ id: '', name: file.name, mime: 'audio/mpeg', duration: 3, size: file.size, file: await lib.store.upload(file) })
  };
  return host;
}
const at = (host, circle, part) => host.find(circle, part);
const stores = (host) => host.around().map((s) => s.store);
const fileCount = (host) => stores(host).reduce((n, s) => n + s.files.size, 0);
const real = (s) => s.all().filter((e) => e.kind !== 'importlog');
const picture = (host) => JSON.stringify(stores(host).map((s) => real(s).map((e) => [e.id, e.kind, e.data]).sort()));

/* -- The set -------------------------------------------------------------------------------------------------------------------------- */
const knowledge = {
  format: 'recreatio.cogita.course', version: 1, name: 'Lights', wholeWorld: true,
  settings: [{ ref: '@lights/settings', handle: 'lights' }],
  kinds: [{ ref: '@lights/idea', name: 'Idea', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] }],
  entities: [{ ref: '@lights/idea/silence', kinds: ['@lights/idea'], data: { name: 'Silence' } }, { ref: '@lights/idea/lamp', kinds: ['@lights/idea'], data: { name: 'Lamp' } }],
  media: [{ ref: '@lights/media/bell', name: 'Bell', mime: 'audio/mpeg', package: 'media/bell.mp3' }]
};
const wide = {
  format: 'recreatio/scriptorium', version: 1,
  entries: [
    { kind: 'project', key: 'harbour', data: { title: 'Harbour', projectType: 'series' } },
    { kind: 'text', key: 'quiet', data: { title: 'A quiet harbour', body: 'About [[silence|@@lights:@lights/idea/silence]] at dawn.', about: ['@@lights:@lights/idea/silence'], status: 'final', date: '2020-05-10', project: '@harbour', materials: [{ kind: 'text', label: 'A made-up story' }] } },
    { kind: 'delivery', key: 'quiet-said', data: { texts: ['@quiet'], date: '2020-05-10', place: 'Harbour chapel', transcript: '[00:01] The lamp was lid.', recordings: [{ package: 'recordings/quiet.mp3', kind: 'audio' }] } }
  ]
};
const narrow = {
  format: 'recreatio/scriptorium', version: 1,
  entries: [
    { kind: 'addition', data: { of: '@quiet', items: { questions: [{ id: 'q1', text: 'Was it really dawn?', at: '0:01' }], improve: [{ kind: 'unclear', text: 'Shorter beginning.' }], materials: [{ kind: 'file', label: 'My sheet', package: 'papers/harbour.pdf' }] } } },
    { kind: 'addition', data: { of: '@quiet-said', items: { corrections: [{ at: '0:01', quote: 'The lamp was lid', was: 'lid', right: 'lit' }] } } }
  ]
};
const doc = (parts) => ({
  format: S.COLLECTION_SET_FORMAT, version: 1, name: 'Made-up archive',
  circles: [{ id: 'all', name: 'Everyone', suggest: 'public' }, { id: 'me', name: 'Only me', suggest: 'private', belongsTo: ['all'] }], parts
});
const PARTS = [
  { circle: 'all', part: 'scriptorium', document: 'parts/wide.json' }, { circle: 'all', part: 'knowledge', document: 'parts/lights.json' }, { circle: 'me', part: 'scriptorium', document: 'parts/narrow.json' }
];
const FILES = { 'media/bell.mp3': 'bell', 'recordings/quiet.mp3': 'quiet', 'papers/harbour.pdf': 'sheet', 'papers/nobody.pdf': 'nobody' };
async function zipOf(parts, docs, files) {
  const all = { 'collection-set.json': JSON.stringify(doc(parts)), ...Object.fromEntries(Object.entries(docs).map(([k, v]) => [k, JSON.stringify(v)])), ...files };
  return new File([await zipStore(Object.entries(all).map(([name, text]) => ({ name, blob: new Blob([text]) })))], 'archive.zip');
}
async function openZip(files) {
  const open = await F.openSetFiles(files);
  const r = S.readSet(open.doc);
  assert.ok('set' in r, JSON.stringify(r));
  const docs = new Map();
  for (const p of r.set.parts) docs.set(p.index, typeof p.document === 'string' ? await open.read(p.document) : p.document);
  return { set: r.set, docOf: (p) => docs.get(p.index), open };
}
const DOCS = { 'parts/wide.json': wide, 'parts/lights.json': knowledge, 'parts/narrow.json': narrow };
const whole = await openZip([await zipOf(PARTS, DOCS, FILES)]);
const quiet = () => undefined;
const partOf = (preview, circle, part) => preview.parts.find((x) => x.part.circle === circle && x.part.part === part);
const errorsOf = (preview) => preview.parts.filter((x) => x.error !== undefined).map((x) => x.error);

/* == one ZIP ========================================================================================================================= */
const home = place();
{
  const preview = await R.previewSet(whole, home);
  eq(errorsOf(preview), [], 'preview: every part can be planned');
  ok(home.made.size === 0, 'preview: nothing is made');
  eq(whole.set.parts.map((p) => p.part), ['knowledge', 'scriptorium', 'scriptorium'], 'the knowledge base comes before the texts');
  eq(preview.missing, [], 'preview: the links into the base find their target, though the base does not exist yet');
  eq(preview.nobody, ['papers/nobody.pdf'], 'preview: the file nobody names is listed');
  ok(partOf(preview, 'all', 'scriptorium').files.count === 1 && partOf(preview, 'me', 'scriptorium').files.count === 1 && partOf(preview, 'all', 'knowledge').files.count === 1, 'preview: how many files go up, per circle');
  ok(partOf(preview, 'all', 'knowledge').warnings.some((w) => w.includes('wholeWorld')), 'preview: "wholeWorld" deletes nothing in a set, and says so');
  const r = await R.runSet(whole, preview, home, quiet);
  ok(r.changed, 'run: saved');
  const pub = at(home, 'all', 'scriptorium');
  const mine = at(home, 'me', 'scriptorium');
  const base = at(home, 'all', 'knowledge');
  const silence = base.all().find((e) => e.data._ref === '@lights/idea/silence' || String(e.data._ref).endsWith('idea/silence'));
  const text = pub.ownByKey('quiet');
  ok(silence !== undefined && text.data.about.includes(silence.id), 'run: "about" points at the entry of the base');
  ok(text.data.body.includes('@@lights:'), 'run: the link in the words is kept');
  eq(statementOf(mine).wider, [pub.libraryId], 'run: the narrower collection belongs to the wider one');
  ok(pub.ownByKey('quiet-said').data.recordings[0].file !== undefined && pub.files.size === 1, 'run: the recording hangs at its delivery');
  const addition = mine.all().find((e) => e.kind === 'addition' && e.data.of === text.id);
  ok(addition.data.items.materials[0].file !== undefined && mine.files.size === 1, 'run: the PDF hangs at the addition');
  const bell = base.all().find((e) => e.kind === 'media');
  ok(bell.data.file !== undefined && base.files.size === 1, 'run: the sound hangs at its medium');
  ok(!JSON.stringify(pub.all()).includes('harbour.pdf') && !JSON.stringify(pub.all()).includes(mine.libraryId), 'run: the wider collection knows nothing of the narrower one');
  ok(!('materials' in pub.ownByKey('harbour').data), 'whose file: a PDF with the name of the project, named only in the narrower part, does not hang at the project');
  ok(fileCount(home) === 3, 'run: three files, the one nobody names stays outside');

  const before = picture(home);
  const saves = stores(home).map((s) => s.saves);
  const again = await R.previewSet(whole, home);
  ok(again.nothing && again.missing.length === 0, `again: no changes — ${JSON.stringify(again.parts.filter((x) => !x.nothing).map((x) => [x.part.circle, x.part.part, x.lines, x.files]))}`);
  const r2 = await R.runSet(whole, again, home, quiet);
  ok(!r2.changed && picture(home) === before && fileCount(home) === 3, 'again: the run changes nothing');
  eq(stores(home).map((s) => s.saves), saves, 'again: not one save, no new record');
}

/* == the desk's answers survive the next import ====================================================================================== */
{
  const mine = at(home, 'me', 'scriptorium');
  const [q] = mine.all().filter((e) => e.kind === 'addition' && e.data.items.questions !== undefined);
  const [c] = mine.all().filter((e) => e.kind === 'addition' && e.data.items.corrections !== undefined);
  eq(c.data.items.corrections[0].proposed, 'yes', 'answers: a correction from a file waits for my yes');
  await mine.save({ id: q.id, kind: 'addition', data: { ...q.data, items: { ...q.data.items, questions: [{ ...q.data.items.questions[0], answer: 'Yes.', done: 'yes' }] } } });
  const { proposed: _p, ...taken } = c.data.items.corrections[0];
  await mine.save({ id: c.id, kind: 'addition', data: { ...c.data, items: { corrections: [taken] } } });
  ok((await R.previewSet(whole, home)).nothing, 'answers: the same ZIP again changes nothing, the answer and the taken correction stay');
  /* let out into the wider delivery: it is not brought back into the addition */
  const pub = at(home, 'all', 'scriptorium');
  const said = pub.ownByKey('quiet-said');
  await pub.save({ id: said.id, kind: 'delivery', key: said.key, data: { ...said.data, corrections: [taken] } });
  await mine.remove(c.id);
  const p = await R.previewSet(whole, home);
  await R.runSet(whole, p, home, quiet);
  ok(!mine.all().some((e) => e.kind === 'addition' && e.data.items?.corrections !== undefined), 'answers: a correction I let out does not come back into the addition');
  ok(pub.ownByKey('quiet-said').data.corrections.length === 1 && pub.ownByKey('quiet-said').data.corrections[0].proposed === undefined, 'answers: and stays taken outside');
}

/* == the desk and the page ============================================================================================================ */
{
  const there = place();
  const asked = structuredClone(narrow);
  asked.entries[0].data.items.improve.push({ kind: 'unclear', point: 'p1', text: 'At a point.' });
  asked.entries[0].data.items.questions.push({ id: 'q2', text: 'Who was there?' });
  asked.entries[1].data.items.questions = [{ id: 'q1', text: 'What bell is this?', at: '0:01' }];
  asked.entries[1].data.items.corrections.push({ at: '0:01', was: 'lamp', right: 'lantern' }, { at: '0:01', was: 'The', right: 'A' });
  const open = await openZip([await zipOf(PARTS, { ...DOCS, 'parts/narrow.json': asked }, FILES)]);
  const preview = await R.previewSet(open, there);
  ok(partOf(preview, 'me', 'scriptorium').lines.some((l) => l.includes('3 open points')), `numbers: the preview counts the points of additions — ${partOf(preview, 'me', 'scriptorium').lines.join(' | ')}`);
  await R.runSet(open, preview, there, quiet);
  const pub = at(there, 'all', 'scriptorium');
  const mine = at(there, 'me', 'scriptorium');
  const text = pub.ownByKey('quiet');
  const said = pub.ownByKey('quiet-said');
  let desk = W.deskLists(mine);
  eq([desk.decide.length, desk.listen.length, desk.corrections.length], [3, 2, 3], 'desk: the points and corrections of additions stand there');
  ok(W.deskLists(pub).decide.length === 0, 'desk: the wider circle\'s desk says nothing of them');
  const point = desk.decide.find((p) => p.text === 'Was it really dawn?');
  ok(point.entry.id === text.id && point.at === 1 && point.addition.kind === 'addition' && desk.corrections[0].delivery.id === said.id, 'desk: with the thing it belongs to and its moment');

  const page = () => {
    const things = [pub.own(text.id), pub.own(said.id)];
    const added = new Map(things.map((e) => [e.id, A.combine(e, A.additionsTo(e.id, [mine]))]));
    return P.pageWork(things[0], [things[1]], pub.libraryId, true, added);
  };
  let w = page();
  const group = w.groups.find((g) => g.from === mine.libraryId.toLowerCase());
  eq([group.points.length, group.check], [3, 3], 'numbers: the page says what the desk says');
  ok(w.points.filter((p) => p.what.at === 1 && p.what.delivery === said.id).length === 2 && w.corrections.get(said.id).length === 3, 'page: points and corrections at their moment of the recording');
  ok(P.notePlaced(w.notes.find((n) => n.what.text === 'At a point.').what, (id) => id === 'p1', [said]) && !P.notePlaced(w.notes.find((n) => n.what.text !== 'At a point.').what, () => true, [said]), 'page: a note at its plan point; one without a place stays in the list');

  const outside = JSON.stringify([pub.own(text.id).data, pub.own(said.id).data]);
  await mine.saveAll([{ id: point.addition.id, kind: 'addition', data: W.answerAdded(point.addition.data, point.id, 'Yes.') }]);
  const settle = async (was, how) => {
    const c = W.deskLists(mine).corrections.find((x) => x.was === was);
    const next = W.settleAdded(mine.own(c.addition.id).data, c.id, how, pub.own(said.id).data);
    await saveTogether([...(next.delivery === null ? [] : [await pub.prepareSave([{ id: said.id, kind: 'delivery', key: said.key, data: next.delivery }])]), await mine.prepareSave([{ id: c.addition.id, kind: 'addition', data: next.addition }])]);
  };
  await settle('lamp', 'here');
  await settle('The', 'refuse');
  ok(JSON.stringify([pub.own(text.id).data, pub.own(said.id).data]) === outside, 'desk: an answer, a correction kept here and a refused one change nothing in the wider circle');
  const before = pub.own(said.id).data;
  await settle('lid', 'out');
  const { corrections, ...others } = pub.own(said.id).data;
  eq(others, before, 'desk: of the wider delivery only the corrections change');
  ok(corrections.length === 1 && corrections[0].right === 'lit' && corrections[0].proposed === undefined, 'desk: the correction I let out stands there, taken');
  const left = mine.all().find((e) => e.kind === 'addition' && e.data.of === said.id).data.items;
  eq(left.corrections.map((c) => [c.was, c.proposed ?? '']), [['lamp', '']], 'desk: it left the addition; the one kept here stays, taken');
  desk = W.deskLists(mine);
  w = page();
  eq([desk.decide.length, desk.corrections.length], [2, 0], 'desk: what is answered is gone');
  eq(w.groups.map((g) => [g.points.length, g.check]), [[2, 0]], 'numbers: and the page says the same');
  ok(mine.own(point.addition.id).data.items.questions.find((q) => q.id === point.id).answer === 'Yes.' && mine.own(point.addition.id).data.items.materials.length === 1, 'desk: the answer lies in the addition, the rest of it untouched');

  const items = mine.own(point.addition.id).data.items.questions;
  const typed = itemsFromLines('questions', items, 'Was it really dawn?\nWho was there, then?\nA new one?');
  ok(typed[0] === items[0] && typed.length === 3 && typed[2].id !== items[0].id && typed[2].id !== items[1].id, 'form: a line that did not change keeps its moment and its answer');
  eq(itemsFromLines('corrections', left.corrections, ''), left.corrections, 'form: corrections, which are no lines, are not lost');
}

/* == the parts of the app are there before anything is written ========================================================================= */
{
  const there = place();
  const first = await R.previewSet(whole, there);
  there.ready = async () => { throw new Error('words pl ab12: 404'); };
  let why = null;
  await assert.rejects(() => R.runSet(whole, first, there, quiet), (e) => { why = e; return e instanceof R.SetStopped; });
  ok(there.made.size === 0 && why.reached.saved.length === 0 && why.reached.half === null && why.reached.left.length === 3, 'a part of the app is missing at the start: nothing is made, nothing is written, and it says so');
}

/* == the copies for the assistant wait ================================================================================================== */
{
  const there = place();
  const seen = [];
  there.ready = async () => { ok(Q.importRuns() && Q.copyLater('one', () => { seen.push('first'); }) && Q.copyLater('one', () => { seen.push('last'); }), 'copies: while a run goes on they are only noted'); };
  const first = await R.previewSet(whole, there);
  const say = () => { ok(seen.length === 0, 'copies: none in the middle of the run'); };
  await R.runSet(whole, first, there, say);
  await new Promise((r) => { setTimeout(r, 5); });
  eq([seen, Q.importRuns(), Q.copyLater('two', quiet)], [['last'], false, false], 'copies: afterwards once per collection; without a run at once');
}

/* == broken off, continued, taken back, again ========================================================================================= */
{
  const there = place();
  const first = await R.previewSet(whole, there);
  const make = there.create;
  let why = null;
  there.create = async (c, p) => { const s = await make(c, p); if (c === 'me') s.breakAt = 0; return s; };
  await assert.rejects(() => R.runSet(whole, first, there, quiet), (e) => { why = e; return e instanceof R.SetStopped && e.message.includes('network'); });
  eq([why.reached.saved.length, why.reached.half, why.reached.left], [2, 'Only me · Scriptorium', []], 'broken off: it says what is saved and where files are missing');
  const mine = at(there, 'me', 'scriptorium');
  ok(fileCount(there) === 2 && mine.all().some((e) => e.kind === 'addition'), 'broken off: what was saved and uploaded stays');
  mine.breakAt = undefined;
  const next = await R.previewSet(whole, there);
  ok(partOf(next, 'me', 'scriptorium').files.count === 1 && partOf(next, 'all', 'knowledge').nothing && partOf(next, 'all', 'scriptorium').nothing, 'broken off: only what is missing is left');
  const r = await R.runSet(whole, next, there, quiet);
  ok(r.continued && fileCount(there) === 3, 'broken off: the same ZIP goes on under the same record');
  ok((await R.previewSet(whole, there)).nothing, 'broken off: then nothing is left');
  const undo = U.lastSetImport(stores(there));
  ok(undo.name === 'Made-up archive' && undo.finished && undo.later.length === 0 && undo.closed === 0, 'undo: one record for both runs');
  await undo.run(false);
  ok(stores(there).every((s) => real(s).every((e) => e.kind === 'settings')), `undo: every entry of the import is gone — ${stores(there).flatMap((s) => real(s).map((e) => e.kind)).join()}`);
  eq(fileCount(there), 0, 'undo: the files too');
  ok(U.lastSetImport(stores(there)) === null, 'undo: nothing left to take back');
  const back = await R.previewSet(whole, there);
  await R.runSet(whole, back, there, quiet);
  ok((await R.previewSet(whole, there)).nothing && fileCount(there) === 3, 'undo: the same ZIP can come in again');

  /* changed after the import: kept, and said */
  const pub = at(there, 'all', 'scriptorium');
  const text = pub.ownByKey('quiet');
  await pub.save({ id: text.id, kind: 'text', key: 'quiet', data: { ...text.data, title: 'My own title' } });
  const later = U.lastSetImport(stores(there));
  eq(later.later, ['My own title'], 'undo: what I changed after the import is named');
  await later.run(false);
  ok(pub.ownByKey('quiet')?.data.title === 'My own title' && pub.ownByKey('harbour') === undefined, 'undo: and kept, the rest goes');
}

/* == an older version without files, base and links ==================================================================================== */
{
  const there = place();
  const bare = structuredClone(wide);
  delete bare.entries[1].data.about;
  delete bare.entries[2].data.recordings;
  const bareNarrow = structuredClone(narrow);
  delete bareNarrow.entries[0].data.items.materials;
  const old = await openZip([await zipOf(PARTS.filter((p) => p.part !== 'knowledge'), { 'parts/wide.json': bare, 'parts/narrow.json': bareNarrow }, {})]);
  const p0 = await R.previewSet(old, there);
  ok(p0.missing.some((m) => m.ref.includes('lights')), 'older: without the base the link in the words is named, it waits for the tick');
  await assert.rejects(() => R.runSet(old, { missing: [] }, there, quiet), R.SetStopped, 'older: without the tick nothing goes');
  await R.runSet(old, p0, there, quiet);
  const pub = at(there, 'all', 'scriptorium');
  const ids = real(pub).map((e) => e.id).sort();
  const mineIds = real(at(there, 'me', 'scriptorium')).map((e) => e.id).sort();
  const p1 = await R.previewSet(whole, there);
  eq([errorsOf(p1), p1.missing], [[], []], 'older: with the base every link finds its target');
  await R.runSet(whole, p1, there, quiet);
  eq(real(pub).map((e) => e.id).sort(), ids, 'older: no entry twice in the wider circle');
  eq(real(at(there, 'me', 'scriptorium')).map((e) => e.id).sort(), mineIds, 'older: no entry twice in the narrower circle');
  ok(fileCount(there) === 3 && pub.ownByKey('quiet').data.about.length === 1, 'older: the files, the base and the links are added');
  ok((await R.previewSet(whole, there)).nothing, 'older: and then nothing is left');
  await U.lastSetImport(stores(there)).run(false);
  ok(pub.ownByKey('quiet').data.about === undefined && pub.ownByKey('quiet-said').data.recordings === undefined && fileCount(there) === 0, 'older: the undo of the second import leaves the first one as it was');
}

/* == recordings later ================================================================================================================== */
{
  const there = place();
  const { 'recordings/quiet.mp3': sound, ...others } = FILES;
  const zip = await zipOf(PARTS, DOCS, others);
  const without = await openZip([zip]);
  const p = await R.previewSet(without, there);
  eq(partOf(p, 'all', 'scriptorium').files.missing.map((m) => m.path), ['recordings/quiet.mp3'], 'later: the missing recording is named with its circle');
  await R.runSet(without, p, there, quiet);
  const withIt = await openZip([zip, new File([sound], 'quiet.mp3')]);
  const p2 = await R.previewSet(withIt, there);
  ok(partOf(p2, 'all', 'scriptorium').files.count === 1 && p2.nobody.length === 1, 'later: a recording chosen by itself finds its place by its name');
  await R.runSet(withIt, p2, there, quiet);
  ok(at(there, 'all', 'scriptorium').ownByKey('quiet-said').data.recordings[0].file !== undefined && fileCount(there) === 3, 'later: and hangs at its delivery');
}

/* == a public circle ==================================================================================================================== */
{
  const there = place(['all']);
  const asked = structuredClone(wide);
  asked.entries[1].data.questions = [{ id: 'q1', text: 'Which year?', hold: 'yes' }];
  asked.entries[1].data.improve = [{ kind: 'unclear', text: 'A better end.' }];
  asked.entries[2].data.corrections = [{ at: '0:01', was: 'lid', right: 'lit' }];
  asked.entries.push({ kind: 'node', key: 'harbour-1', data: { title: 'First evening', project: '@harbour', notes: 'Only for me.', why: 'Because.' } });
  const input = await openZip([await zipOf(PARTS, { ...DOCS, 'parts/wide.json': asked }, FILES)]);
  const refused = await R.previewSet(input, there);
  ok(partOf(refused, 'all', 'knowledge').error?.includes('public'), 'public: a new base in a public area would be open at once — refused, with the way out');
  await there.create('all', 'knowledge');
  const p = await R.previewSet(input, there);
  eq(errorsOf(p), [], 'public: an existing base may be written');
  ok(partOf(p, 'all', 'scriptorium').lines.some((l) => l.includes('not for visitors')), 'public: the preview says what goes aside');
  await R.runSet(input, p, there, quiet);
  const pub = at(there, 'all', 'scriptorium');
  const mine = at(there, 'me', 'scriptorium');
  const response = JSON.stringify(real(pub));
  for (const word of ['Which year', 'A better end', '"proposed"', 'A made-up story', 'Only for me', 'Because.', '"corrections"', '"questions"']) ok(!response.includes(word), `public: a visitor's response does not hold ${word}`);
  ok(response.includes('at dawn'), 'public: the words of the text are there');
  const added = mine.all().filter((e) => e.kind === 'addition');
  const q = added.find((e) => e.data.of === pub.ownByKey('quiet').id).data.items.questions;
  ok(q.length === 2 && new Set(q.map((x) => x.id)).size === 2 && q.some((x) => x.text === 'Which year?') && q.some((x) => x.text === 'Was it really dawn?'), 'public: two points with the same id are two points');
  ok(JSON.stringify(added).includes('Only for me.') && JSON.stringify(added).includes('A made-up story'), 'public: everything held back lies in the narrower circle');
  const once = await R.previewSet(input, there);
  ok(once.nothing, `public: again, no changes — ${JSON.stringify(once.parts.filter((x) => !x.nothing).map((x) => [x.part.circle, x.part.part, x.lines]))}`);
}

/* == before an area becomes public ======================================================================================================= */
{
  const pub = at(home, 'all', 'scriptorium');
  const mine = at(home, 'me', 'scriptorium');
  const text = pub.ownByKey('quiet');
  await pub.save({ id: text.id, kind: 'text', key: 'quiet', data: { ...text.data, questions: [{ id: 'q1', text: 'Held?', hold: 'yes' }] } });
  const o = V.openingOf(pub.all());
  const row = o.rows.find((r) => r.entry.id === text.id);
  const counted = V.openingOf([...pub.all(), { id: 'q', kind: 'quote', data: {} }, { id: 'w', kind: 'wording', data: {} }, { id: 't', kind: 'sourcetext', data: {} }, { id: 'f', kind: 'figures', data: { items: [{ file: { file: 'a' }, more: [{ name: 'b', file: { file: 'b' } }] }, { file: { file: 'a' } }] } }]).sources;
  ok(counted.whole - o.sources.whole === 2 && counted.quotes - o.sources.quotes === 1 && counted.pictures === 2, 'opening: whole texts, quotations and pictures of others are counted, each picture once');
  ok(o.texts === 1 && row.privateCount === 1 && row.proposedCount === 1 && row.held, 'opening: how many texts, what private work and which held point lie there');
  const moved = await H.moveAside(pub, pub.all(), mine);
  ok(moved >= 2 && V.openingOf(pub.all()).rows.every((r) => r.privateCount + r.proposedCount === 0), 'opening: moved into the narrower circle, for all entries at once');
  const items = mine.all().find((e) => e.kind === 'addition' && e.data.of === text.id).data.items;
  ok(items.questions.length === 2 && items.questions.some((q) => q.answer === 'Yes.') && items.questions.some((q) => q.text === 'Held?'), 'opening: beside what was there, the answer kept');
  ok((await H.moveAside(pub, pub.all(), mine)) === 0, 'opening: a second time there is nothing to move');
  const seen = V.visitorData('text', { title: 'T', body: 'Words.', aiUnchecked: 'yes', aiFields: 'body', questions: [{ text: 'x' }], materials: [{ label: 'a', proposed: 'yes' }, { label: 'b' }] });
  eq(seen, { title: 'T', body: 'Words.', materials: [{ label: 'b' }] }, 'a visitor: the words of an unchecked text, no point, no proposed item, no mark');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-set-import: ${checks} passed`);
