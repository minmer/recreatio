/**
 * 2026-12-25 — WHAT THE ARCHIVE NEEDS IN THE DATA (common goal, package 3), without a browser and without the service, on a
 * made-up archive (no content of the owner):
 *
 *   1  finished or being built: one function (`library/finished.ts`) — text, project, index, node, delivery, work, a draft
 *   2  the archive goes in: text types (one repeats a core field: a warning), a place of service whose parish is an area,
 *      an index with its entrance, an overview text and an intro, a musical, a series, texts with open points, a delivery,
 *      a draft of a new version, a link to the music in the Library
 *   3  a second import of the same file changes nothing
 *   4  open points: an import adds, never answers, reopens or removes an answered one
 *   5  an index and a draft are no structures and no sermons; a draft is never a link target, never published; "hold" refuses
 *   6  a second index for the same entrance: a warning
 *   7  undoing the import leaves the Scriptorium empty (only the trash and the records)
 *   8  the Library: a score with versions — a second import changes nothing, a stored version never changes; a work being made
 *   9  MCP sees the state: the snapshot says "finished" or "building"
 *  10  the starter set of text types repeats no core field
 *  11  (package 4) the table „what belongs where" stands once and goes into both formats and guide-where
 *  12  (package 4) the preview says where everything will stand; look-alikes in one grouped line; music versions named
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-archive-data-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { planScriptoriumImport, importLogs, planUndoItems } from '${app}scriptorium/scriptoriumJson';
export * as UN from '${app}scriptorium/importUndo';
export * as TR from '${app}scriptorium/trash';
export * as FI from '${app}library/finished';
export * as OP from '${app}scriptorium/openPoints';
export * as AC from '${app}scriptorium/archiveChecks';
export * as SM from '${app}scriptorium/sermons/sermonModel';
export { publishBlock } from '${app}scriptorium/sermons/publishBlock';
export { storePlace } from '${app}library/namePlaces';
export { planLibraryImport } from '${app}library/libraryJson';
export { entryTitle, kindOf } from '${app}library/libraryKinds';
export { snapshotDoc } from '${app}aiAccess/aiSnapshot';
export * as BE from '${app}library/belongs';
export * as IS from '${app}library/importStand';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { UN, TR, FI, OP, AC, SM } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- A store in memory, saved like the service (as app-scriptorium-fix-check) ---------------------------------------------------- */
let seq = 0;
const uid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
function memory(libraryId, entries = []) {
  const list = entries.map((e) => ({ version: 1, ...e }));
  const tombs = new Map();
  const s = {
    libraryId, list, areaId: 'area', revision: 1,
    all: () => list, own: (id) => list.find((e) => e.id.toLowerCase() === String(id).toLowerCase()), ownByKey: (k) => list.find((e) => e.key === String(k).replace(/^@/, '')),
    get: (id) => s.own(id), byKey: (k) => s.ownByKey(k),
    backlinks: (id) => list.filter((e) => JSON.stringify(e.data).includes(id) && e.id !== id),
    title: (e) => X.entryTitle(e, s), filesOf: (id) => TR.filesIn(s.own(id)?.kind ?? '', s.own(id)?.data ?? {}),
    save(inputs, remove = []) {
      for (const id of remove) {
        const i = list.findIndex((e) => e.id === id);
        if (i < 0) throw new Error(`remove unknown ${id}`);
        tombs.set(id, list[i].version + 1);
        list.splice(i, 1);
      }
      for (const x of inputs) {
        const data = Object.fromEntries(Object.entries(x.data).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)));
        const was = s.own(x.id ?? '');
        if (was === undefined) { list.push({ id: x.id ?? uid(), kind: x.kind, ...(x.key === undefined ? {} : { key: x.key }), data, version: (x.restoreVersion ?? 0) + 1 }); tombs.delete(x.id); }
        else list[list.indexOf(was)] = { ...was, ...(x.key === undefined ? {} : { key: x.key }), data, version: was.version + 1 };
      }
    }
  };
  return s;
}
const run = (s, p, at = '2026-12-25T10:00:00Z') => {
  const importId = uid();
  const trash = TR.trashEntriesFor(s, p.remove, { at, importId, mergedInto: p.mergedInto });
  const items = X.planUndoItems(p, (id) => s.own(id), trash.trashOf);
  const logs = X.importLogs(p.changes, at, { importId, items }).map((l) => ({ id: uid(), ...l }));
  s.save([...p.drafts.map((d) => ({ id: d.id, kind: d.kind, key: d.key, data: d.data })), ...trash.inputs, ...logs], p.remove);
  return importId;
};
const undo = (s, importId) => {
  const r = UN.importRuns(s.all()).find((x) => x.importId === importId);
  const u = UN.planUndo(UN.undoItemsIn(r.logs), s.all(), new Map());
  const back = TR.restorePlan(u.restore, (id) => s.own(id) !== undefined);
  const trash = TR.trashEntriesFor(s, u.toTrash.map((e) => e.id), { at: '2026-12-25T11:00:00Z', importId, reason: 'undo' });
  s.save([...back.inputs, ...u.saves, ...trash.inputs, ...r.logs.map((l) => ({ id: l.id, kind: l.kind, data: { ...l.data, undoneAt: '2026-12-25T11:00:00Z' } }))], [...u.toTrash.map((e) => e.id), ...back.remove]);
  return u;
};

/* The Library beside the Scriptorium: a piece of music (made up). */
const PIECE = '0bbbbbbb-0000-4000-8000-000000000001';
const libraryPlace = { id: 'LIB', name: 'Biblioteka', find: (token) => (token === 'nr-7' || token === PIECE ? PIECE : undefined) };
const plan = (entries, s, ctx = {}) => {
  const p = X.planScriptoriumImport({ format: 'recreatio/scriptorium', version: 1, entries }, s, { places: () => [libraryPlace], ...ctx });
  assert.ok(!('error' in p), `plan failed: ${p.error}`);
  return p;
};

/* -- 1. finished or being built ---------------------------------------------------------------------------------------------------- */
{
  const look = memory('F', [
    { id: 'P1', kind: 'project', data: { projectType: 'series', status: 'writing' } },
    { id: 'P2', kind: 'project', data: { projectType: 'index', entrance: 'theme' } },
    { id: 'N1', kind: 'node', data: { project: 'P1' } },
    { id: 'N2', kind: 'node', data: { project: 'P2' } },
    { id: 'N3', kind: 'node', data: { project: 'P1', status: 'done' } },
    { id: 'T1', kind: 'text', data: { status: 'final' } },
    { id: 'T2', kind: 'text', data: {} },
    { id: 'T3', kind: 'text', data: {} },
    { id: 'T4', kind: 'text', data: { status: 'draft' } },
    { id: 'T5', kind: 'text', data: { status: 'final', revises: 'T1' } },
    { id: 'D1', kind: 'delivery', data: { texts: ['T3', 'T4'] } },
    { id: 'W1', kind: 'work', data: { workType: 'piece' } },
    { id: 'W2', kind: 'work', data: { workType: 'piece', status: 'draft' } }
  ]);
  const f = FI.finishedIn(look);
  const of = (id) => f(look.own(id));
  eq(['P1', 'P2', 'N1', 'N2', 'N3'].map(of), [false, true, false, true, true], '1: project done or index; node by its project or done');
  eq(['T1', 'T2', 'T3', 'T4', 'T5'].map(of), [true, false, true, false, false], '1: text final, or delivered and not idea/draft/revision; a draft of a new version never');
  eq(['D1', 'W1', 'W2'].map(of), [true, true, false], '1: a delivery always; a work unless its status says otherwise');
  eq(FI.isFinished(look.own('T3'), look), true, '1: the same through backlinks');
  eq([FI.finishedState(true), FI.finishedState(false)], ['finished', 'building'], '1: the words MCP reads');
}

/* -- 2. the made-up archive goes in ---------------------------------------------------------------------------------------------- */
const AREA = '0ccccccc-0000-4000-8000-000000000001';
const ARCHIVE = [
  { kind: 'texttype', key: 'kazanie-maryjne', data: { name: 'Kazanie maryjne', fields: [{ key: 'tajemnica', label: 'Tajemnica', type: 'line' }] } },
  { kind: 'station', key: 'parafia-a', data: { place: 'Miasteczko', parish: `area:${AREA}`, from: '2020-08-25', to: '2023-08-24', role: 'vicar' } },
  { kind: 'project', key: 'siedem-pytan', data: { projectType: 'index', entrance: 'theme', title: 'Siedem pytań', levels: [{ name: 'Pytanie' }, { name: 'Rozdział' }] } },
  { kind: 'node', key: 'siedem-pytan/zepsute', data: { project: '@siedem-pytan', order: 2, title: 'Co zrobić z tym, co zepsułem?', text: '@przeglad-zepsute', intro: 'Krótkie wprowadzenie do pytania.' } },
  { kind: 'project', key: 'musical-a', data: { projectType: 'musical', title: 'Musical o latarniku', levels: [{ name: 'Akt' }, { name: 'Numer' }, { name: 'Część' }] } },
  { kind: 'project', key: 'niedziele-a', data: { projectType: 'series', title: 'Niedziele A', status: 'writing' } },
  { kind: 'node', key: 'niedziele-a/1', data: { project: '@niedziele-a', order: 1, title: 'Pierwsza niedziela', text: '@chleb' } },
  { kind: 'text', key: 'przeglad-zepsute', data: { title: 'Przegląd: co zrobić z tym, co zepsułem', status: 'draft', body: 'Moje zebranie odpowiedzi.' } },
  { kind: 'text', key: 'chleb', data: { textType: '@kazanie-maryjne', tajemnica: 'Zwiastowanie', title: 'Chleb na drogę', date: '2021-03-07', status: 'final', kinds: ['sunday'],
    body: 'Treść kazania.', materials: [{ kind: 'source', role: 'music', label: 'Pieśń nr 7', ref: '@nr-7' }],
    questions: [{ id: 'q1', text: 'Czy na pewno w 1987?', at: '12:40', hold: 'yes' }, { text: 'Kto to powiedział?' }] } },
  { kind: 'text', key: 'chleb-nowy', data: { revises: '@chleb', title: 'Chleb na drogę (nowa wersja)', status: 'revision', body: 'Nowa treść.' } },
  /* a delivery has no key: the archive names it by its id */
  { kind: 'delivery', id: '0eeeeeee-0000-4000-8000-000000000001', data: { texts: ['@chleb'], date: '2021-03-07', place: 'Miasteczko', questions: [{ id: 'd1', text: 'Szum w 3. minucie', at: '3:00', answer: 'Zostawić.', done: 'yes' }] } }
];
const S = memory('SCR');
const first = plan(ARCHIVE, S);
eq(first.created, ARCHIVE.length, '2: every entry of the archive is new');
eq(first.missing ?? [], [], '2: every name found its target (also the music in the Library)');
const chleb = first.drafts.find((d) => d.key === 'chleb');
eq(chleb.data.materials[0].ref, PIECE, '2: the music link is stored as the id of the piece');
eq(chleb.data.questions.map((q) => [q.text, q.hold ?? '', q.answer ?? '']), [['Czy na pewno w 1987?', 'yes', ''], ['Kto to powiedział?', '', '']], '2: open points come in; the one without an id gets one');
ok(chleb.data.questions.every((q) => typeof q.id === 'string' && q.id !== ''), '2: every open point has an id');
const delivery = first.drafts.find((d) => d.kind === 'delivery');
eq(delivery.data.questions.map((q) => [q.answer ?? '', q.done ?? '']), [['', '']], '2: an import never answers a new point (the answer and "done" of the file are dropped)');
const draftText = first.drafts.find((d) => d.key === 'chleb-nowy');
eq(draftText.data.revises, chleb.id, '2: revises is stored as the id of the original');
eq(first.drafts.find((d) => d.kind === 'station').data.parish, `area:${AREA}`, '2: a parish may be the address of an area');
eq(X.entryTitle(first.drafts.find((d) => d.kind === 'station'), S), 'Miasteczko', '2: … and the title names only the place (the area name is sealed)');
eq(first.drafts.find((d) => d.key === 'siedem-pytan').data.entrance, 'theme', '2: an index keeps its entrance');
eq(first.warnings.filter((w) => !/^\d+ /.test(w)), [], '2: no warnings for the archive');
const importId = run(S, first);
const live = () => S.all().filter((e) => e.kind !== 'trash' && e.kind !== 'importlog');
eq(live().length, ARCHIVE.length, '2: saved');

/* -- 3. the same file again ---------------------------------------------------------------------------------------------------------- */
{
  const again = plan(ARCHIVE, S);
  eq(again.drafts.length, 0, '3: a second import of the same file changes nothing');
  eq(again.created, 0, '3: nothing new');
}

/* -- 4. open points: an import adds, never answers, reopens or removes ---------------------------------------------------------- */
{
  const stored = S.ownByKey('chleb');
  const second = stored.data.questions[1];
  /* I answer the second point in the app. */
  S.save([{ id: stored.id, kind: 'text', data: { ...stored.data, questions: [stored.data.questions[0], { ...second, answer: 'Św. Augustyn.', done: 'yes' }] } }]);
  const p = plan([{ kind: 'text', key: 'chleb', data: { questions: [
    { id: 'q1', text: 'Czy na pewno w 1987? (sprawdzić w kronice)', answer: 'Tak.', done: 'yes' },
    { id: second.id, text: 'Kto to powiedział?', answer: '', done: 'no' },
    { text: 'Nowy punkt z importu', hold: 'yes' }
  ] } }], S);
  const q = p.drafts[0].data.questions;
  eq(q.length, 3, '4: nothing removed, one added');
  eq([q[0].text, q[0].answer ?? '', q[0].done ?? ''], ['Czy na pewno w 1987? (sprawdzić w kronice)', '', ''], '4: an unanswered point may change its words, but the import does not answer it');
  eq([q[1].answer, q[1].done], ['Św. Augustyn.', 'yes'], '4: an answered point is neither reopened nor changed');
  eq([q[2].text, q[2].hold], ['Nowy punkt z importu', 'yes'], '4: a new point comes in');
  const leftOut = plan([{ kind: 'text', key: 'chleb', data: { questions: [] } }], S);
  ok(leftOut.drafts.length === 0, '4: a file that leaves the points out removes none');
  const replaced = plan([{ kind: 'text', key: 'chleb', data: { 'questions$': 'replace', questions: [{ text: 'Jedyny' }] } }], S);
  eq(replaced.drafts[0].data.questions.map((x) => x.text), ['Czy na pewno w 1987?', 'Kto to powiedział?', 'Jedyny'], '4: not even "replace" takes a point away');
  eq(OP.heldPoint(S.ownByKey('chleb').data), 'Czy na pewno w 1987?', '4: the held point is named');
  ok(OP.heldPoint({ questions: [{ text: 'x', hold: 'yes', done: 'yes' }] }) === null, '4: a settled point holds nothing');
  /* back as it was, for the undo below: only the field the import wrote */
  S.save([{ id: stored.id, kind: 'text', data: { ...S.ownByKey('chleb').data, questions: stored.data.questions } }]);
}

/* -- 5. index and draft: no structure, no sermon, no link target, never published; hold refuses -------------------------------- */
{
  const look = S;
  const titles = SM.structuresOf(look).map((m) => m.project.data.title);
  eq(titles, ['Niedziele A'], '5: an index (and a musical without sermons) is no structure of sermons');
  ok(!SM.isSermonProject(S.ownByKey('siedem-pytan')), '5: an index is no sermon project');
  ok(!SM.isSermonProject({ kind: 'project', data: { projectType: 'book', kinds: ['sunday'] } }), '5: "has some kinds" no longer makes a structure of sermons');
  const sermons = SM.sermonsIn(look).map((s) => s.title);
  ok(sermons.includes('Chleb na drogę') && !sermons.some((t) => t.includes('nowa wersja')), '5: the draft of a new version is no sermon on the shelf');
  ok(!sermons.includes('Przegląd: co zrobić z tym, co zepsułem'), '5: the overview under an index stays private (no sermon by its place)');
  const place = X.storePlace(S, 'Skryptorium');
  eq([place.find('chleb') === S.ownByKey('chleb').id, place.find('chleb-nowy')], [true, undefined], '5: a draft is never the target of a link; its original is');
  const chlebId = S.ownByKey('chleb').id;
  const draft = { title: 'Chleb na drogę', content: { text: { id: chlebId }, deliveries: [] } };
  ok(/Czy na pewno w 1987\?/.test(X.publishBlock({ drafts: [draft] }, (id) => S.own(id)) ?? ''), '5: "hold" refuses publishing and names the point');
  const newId = S.ownByKey('chleb-nowy').id;
  ok(/draft of a new version/.test(X.publishBlock({ drafts: [{ title: 'x', content: { text: { id: newId }, deliveries: [] } }] }, (id) => S.own(id)) ?? ''), '5: a draft of a new version is never published');
}

/* -- 6. a second index for the same entrance ----------------------------------------------------------------------------------------- */
{
  const p = plan([{ kind: 'project', key: 'inne-pytania', data: { projectType: 'index', entrance: 'theme', title: 'Inne pytania' } }], S);
  ok(p.warnings.some((w) => w.includes('Siedem pytań') && w.includes('Inne pytania')), '6: a second index for the same entrance: a warning naming both');
  const q = plan([{ kind: 'project', key: 'dni', data: { projectType: 'index', entrance: 'occasion', title: 'Dni' } }], S);
  ok(!q.warnings.some((w) => w.includes('Dni')), '6: another entrance: no warning');
  const tt = plan([{ kind: 'texttype', key: 'katecheza', data: { name: 'Katecheza', fields: [{ key: 'grupaWiekowa', label: 'Grupa wiekowa', type: 'line' }, { key: 'czas', label: 'Czas', type: 'number' }] } }], S);
  ok(tt.warnings.some((w) => w.includes('grupaWiekowa') && w.includes('audience')), '6: a text type field that repeats a core field: a warning');
  eq(tt.drafts[0].data.fields.map((f) => f.key), ['grupaWiekowa', 'czas'], '6: … the field is kept');
}

/* -- 7. undo leaves the Scriptorium empty ------------------------------------------------------------------------------------------- */
{
  const u = undo(S, importId);
  eq(u.conflicts.length, 0, '7: no conflict');
  eq(live().map((e) => e.kind), [], '7: after undo nothing of the archive is left (only the trash and the records)');
  ok(S.all().some((e) => e.kind === 'trash'), '7: what came in lies in the trash');
}

/* -- 8. the Library: versions of a score, a work being made ------------------------------------------------------------------------- */
{
  const L = memory('LIB');
  const f1 = { file: '11111111-1111-4111-8111-111111111111', type: 'file', name: 'nr7.mxl' };
  const f2 = { file: '22222222-2222-4222-8222-222222222222', type: 'file', name: 'nr7-po-probie.musicxml' };
  const LIB = [
    { kind: 'work', key: 'nr-7', data: { workType: 'piece', title: 'Pieśń latarnika' } },
    { kind: 'work', key: 'nr-7-nuty', data: { workType: 'score', title: 'Pieśń latarnika — nuty', piece: '@nr-7',
      files: [{ id: 'v1', label: 'MusicXML', file: f1, version: '2026-12-01', current: 'no' }, { id: 'v2', label: 'MusicXML', file: f2, version: '2026-12-20', current: 'yes' }] } },
    { kind: 'work', key: 'nr-8', data: { workType: 'piece', title: 'Nowa pieśń', status: 'draft' } }
  ];
  const doc = (entries) => ({ format: 'recreatio/library', version: 1, entries });
  const p1 = X.planLibraryImport(doc(LIB), L);
  ok(!('error' in p1), `8: the Library part plans (${p1.error ?? ''})`);
  L.save(p1.drafts.map((d) => ({ id: d.id, kind: d.kind, key: d.key, data: d.data })));
  const p2 = X.planLibraryImport(doc(LIB), L);
  eq(p2.drafts.length, 0, '8: a second import of the Library part changes nothing');
  const changed = X.planLibraryImport(doc([{ kind: 'work', key: 'nr-7-nuty', data: { files: [{ id: 'v1', label: 'MusicXML', file: f2, version: '2026-12-01' }] } }]), L);
  const files = changed.drafts[0]?.data.files ?? L.ownByKey('nr-7-nuty').data.files;
  eq(files.map((f) => [f.version, f.file.file]), [['2026-12-01', f1.file], ['2026-12-20', f2.file]], '8: a stored version never changes and is never removed');
  ok(changed.warnings.some((w) => w.includes('2026-12-01')), '8: … and the import says so');
  eq(FI.isFinished(L.ownByKey('nr-8'), L), false, '8: a work with status "draft" is being built');
}

/* -- 9. MCP sees the state ------------------------------------------------------------------------------------------------------------- */
{
  const store = memory('ST', [
    { id: '0ddddddd-0000-4000-8000-000000000001', kind: 'text', key: 'a', data: { title: 'Gotowy', status: 'final' } },
    { id: '0ddddddd-0000-4000-8000-000000000002', kind: 'text', key: 'b', data: { title: 'Szkic', status: 'draft' } }
  ]);
  const snap = X.snapshotDoc([{ store, kind: 'writing', name: 'Skryptorium' }], 'ST', 'now');
  eq(snap.entries.map((e) => [e.title, e.state]), [['Gotowy', 'finished'], ['Szkic', 'building']], '9: the snapshot says finished or building');
}

/* -- 10. the starter set of text types ------------------------------------------------------------------------------------------------ */
{
  const set = JSON.parse(await readFile(join(process.cwd(), '..', 'templates', 'sermons', 'rodzaje-tekstow.json'), 'utf8'));
  const repeats = set.entries.flatMap((e) => (e.data.fields ?? []).filter((f) => AC.repeatsCore(f.key, f.label ?? '') !== null).map((f) => `${e.key}.${f.key}`));
  eq(repeats, [], '10: the starter set repeats no core field');
}

/* -- 11. what belongs where ------------------------------------------------------------------------------------------------------- */
{
  const table = X.BE.belongsTable();
  eq(table.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| What | Where |')).length, X.BE.BELONGS.length, '11: one line per row of the table');
  ok(['recreatio', 'notes', 'scriptorium', 'shelf', 'library', 'liturgy', 'cogita'].every((h) => X.BE.BELONGS.some((b) => b.home === h)), '11: every home has a row');
  ok(/revises/.test(table) && /lyrics/.test(table) && /locator/.test(table), '11: new versions, the words of a song and songbooks as selections are in it');
  const formats = JSON.parse(await readFile(join(process.cwd(), '..', 'backend', 'Api', 'Library', 'ImportFormats.json'), 'utf8'));
  const text = (id) => (formats.formats.find((f) => f.id === id)?.parts ?? []).join('');
  ok(text('guide-where').includes('|---|---|---|'), '11: guide-where carries the table (the MCP instructions read it)');
  ok(text('scriptorium').includes('|---|---|---|') && text('library').includes('|---|---|---|'), '11: … and both import formats end with it');
  ok(text('scriptorium').includes('"revises"') && text('scriptorium').includes('"entrance"') && text('library').includes('"current"'), '11: the formats carry examples of what is new');
}

/* -- 12. the preview: where it stands, look-alikes -------------------------------------------------------------------------------- */
{
  const S2 = memory('SCR2', [
    { id: 'TX', kind: 'text', key: 'stare', data: { title: 'Stare kazanie', date: '2022-04-17', occasion: 'Wielkanoc', status: 'final' } },
    { id: 'DX', kind: 'delivery', data: { texts: ['TX'], date: '2022-04-17', transcript: 'Siostry i bracia, dziś wielki dzień, w którym grób jest pusty i wszystko się zmienia.' } }
  ]);
  const p = plan([
    { kind: 'text', key: 'nowe', data: { title: 'Nowe kazanie', date: '2022-04-17', occasion: 'Wielkanoc', status: 'final' } },
    { kind: 'text', key: 'szkic', data: { title: 'Szkic', status: 'draft', questions: [{ id: 'a', text: 'Sprawdzić datę', hold: 'yes' }, { id: 'b', text: 'Dopisać zakończenie' }] } },
    { kind: 'delivery', id: '0fffffff-0000-4000-8000-000000000001', data: { texts: ['@szkic'], date: '2023-01-01', transcript: 'Siostry i bracia, dziś wielki dzień, w którym grób jest pusty i wszystko się zmienia. Inaczej dalej.' } }
  ], S2);
  ok(p.lines.some((l) => /2 finished on the shelf · 1 in the workshop · 2 open points \(1 held back\)/.test(l)), `12: the preview says where everything will stand (${p.lines.join(' | ')})`);
  const look = p.warnings.filter((w) => w.startsWith('Look like stored texts'));
  eq(look.length, 1, '12: look-alikes in one grouped line');
  ok(look[0].includes('Nowe kazanie') && look[0].includes('same day 2022-04-17') && look[0].includes('transcript begins the same'), '12: … the same day and occasion, and the same beginning of a transcript');
  const L = memory('LIB2', [{ id: 'W1', kind: 'work', key: 'barka', data: { workType: 'piece', title: 'Barka' } }]);
  const lp = X.planLibraryImport({ format: 'recreatio/library', version: 1, entries: [{ kind: 'work', key: 'barka-pielgrzymi', data: { workType: 'piece', title: 'Barka' } }] }, L);
  ok(lp.warnings.some((w) => w.startsWith('Versions side by side') && w.includes('Barka')), '12: two versions of a song are named, nothing suggested');
  ok(lp.lines.some((l) => l.includes('1 finished on the shelf')), '12: the Library preview says where it stands too');
}

console.log(`app-archive-data-check: ${checks} checks passed`);
