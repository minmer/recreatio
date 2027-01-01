/**
 * 2026-12-23 — CORRECTING THROUGH THE IMPORT (scriptorium/importFix.ts, importUndo.ts, trash.ts), without a browser and without the
 * service, on made-up entries (the ids of the owner's cases, never their content):
 *
 *   1  remove the correction p9dcfd from the delivery of 24.04        one item out, the rest stays; undo brings it back
 *   2  remove the empty node „V Niedziela Wielkiego Postu"             to the trash, restored under its own id (tombstone version)
 *   3  merge a Zapis duplicate into the imported sermon                deliveries, materials, references move; the duplicate in the trash
 *   4  replace the coverage list of a delivery                         the given list is the whole list; checked corrections stay
 *   5  undo a whole import after a later manual edit                   untouched fields back at once, the edited one asks
 *   6  remove a published text                                         refused; a text with deliveries, a project with nodes too
 *   +  the same document twice changes nothing; check_import lists removals as "judged in the app"; clearRefs; plan points in use
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-scriptorium-fix-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { planScriptoriumImport, importLogs, planUndoItems } from '${app}scriptorium/scriptoriumJson';
export * as UN from '${app}scriptorium/importUndo';
export * as TR from '${app}scriptorium/trash';
export { checkScriptorium } from '${app}importCheck/parts';
export { entryTitle } from '${app}library/libraryKinds';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { UN, TR } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- An archive in memory, saved like the service: versions, tombstones one version above -------------------------------------- */
let seq = 0;
const uid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
function archive(entries) {
  const list = entries.map((e) => ({ version: 1, ...e }));
  const tombs = new Map();
  const s = {
    list, tombs,
    all: () => list, own: (id) => list.find((e) => e.id.toLowerCase() === String(id).toLowerCase()), ownByKey: (k) => list.find((e) => e.key === String(k).replace(/^@/, '')),
    get: (id) => s.own(id), byKey: (k) => s.ownByKey(k),
    backlinks: (id) => list.filter((e) => JSON.stringify(e.data).includes(id) && e.id !== id),
    title: (e) => X.entryTitle(e, s), filesOf: (id) => TR.filesIn(s.own(id)?.kind ?? '', s.own(id)?.data ?? {}),
    /* one save: entries (new, changed, back from a tombstone) and removals, all or nothing */
    save(inputs, remove = []) {
      for (const x of inputs) {
        const was = s.own(x.id);
        if (was === undefined && tombs.has(x.id) && x.restoreVersion !== tombs.get(x.id)) throw new Error(`stale tombstone ${x.id}: ${x.restoreVersion} ≠ ${tombs.get(x.id)}`);
      }
      for (const id of remove) {
        const i = list.findIndex((e) => e.id === id);
        if (i < 0) throw new Error(`remove unknown ${id}`);
        tombs.set(id, list[i].version + 1);
        list.splice(i, 1);
      }
      for (const x of inputs) {
        const data = Object.fromEntries(Object.entries(x.data).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)));
        const was = s.own(x.id);
        if (was === undefined) { list.push({ id: x.id ?? uid(), kind: x.kind, ...(x.key === undefined ? {} : { key: x.key }), data, version: (x.restoreVersion ?? 0) + 1 }); tombs.delete(x.id); }
        else list[list.indexOf(was)] = { ...was, data, version: was.version + 1 };
      }
    }
  };
  return s;
}
const plan = (doc, s, ctx = {}) => {
  const p = X.planScriptoriumImport({ format: 'recreatio/scriptorium', version: 1, entries: doc }, s, ctx);
  assert.ok(!('error' in p), `plan failed: ${p.error}`);
  return p;
};
/* what workImport.ts does: the drafts, the trash entries and the records with old values, in one save */
const run = (s, p, at = '2026-12-23T10:00:00Z') => {
  const importId = uid();
  const trash = TR.trashEntriesFor(s, p.remove, { at, importId, mergedInto: p.mergedInto });
  const items = X.planUndoItems(p, (id) => s.own(id), trash.trashOf);
  const logs = X.importLogs(p.changes, at, { importId, items }).map((l) => ({ id: uid(), ...l }));
  s.save([...p.drafts.map((d) => ({ id: d.id, kind: d.kind, key: d.key, data: d.data })), ...trash.inputs, ...logs], p.remove);
  return importId;
};
const undo = (s, importId, choices = new Map()) => {
  const runs = UN.importRuns(s.all());
  const r = runs.find((x) => x.importId === importId);
  const u = UN.planUndo(UN.undoItemsIn(r.logs), s.all(), choices);
  const back = TR.restorePlan(u.restore, (id) => s.own(id) !== undefined);
  const trash = TR.trashEntriesFor(s, u.toTrash.map((e) => e.id), { at: '2026-12-24T10:00:00Z', importId, reason: 'undo' });
  s.save([...back.inputs, ...u.saves, ...trash.inputs, ...r.logs.map((l) => ({ id: l.id, kind: l.kind, data: { ...l.data, undoneAt: '2026-12-24T10:00:00Z' } }))], [...u.toTrash.map((e) => e.id), ...back.remove]);
  return u;
};
const groupLines = (p, key) => p.groups.find((g) => g.key === key)?.lines ?? [];
const has = (lines, text) => lines.some((l) => l.includes(text));

/* -- The owner's ids, made-up content ------------------------------------------------------------------------------------------ */
const D2404 = '01a29454-4c22-7ee8-bcb0-aa64eeed4a9e';
const NODE5 = '01a2981a-dba8-764e-80a3-e976e36088bb';
const P = '0aaaaaaa-0000-4000-8000-000000000001';
const N0 = '0aaaaaaa-0000-4000-8000-000000000002';
const T1 = '0aaaaaaa-0000-4000-8000-000000000003';
const TDUP = '0aaaaaaa-0000-4000-8000-000000000004';
const DDUP = '0aaaaaaa-0000-4000-8000-000000000005';
const TPUB = '0aaaaaaa-0000-4000-8000-000000000006';
const NT = '0aaaaaaa-0000-4000-8000-000000000007';
const fixture = () => archive([
  { id: P, kind: 'project', key: 'post-2024', data: { title: 'Wielki Post 2024', type: 'cycle' } },
  { id: N0, kind: 'node', data: { title: 'Niedziele', project: P } },
  { id: NODE5, kind: 'node', data: { title: 'V Niedziela Wielkiego Postu', project: P, parent: N0 } },
  { id: NT, kind: 'node', data: { title: 'IV Niedziela', project: P, parent: N0, text: T1 } },
  { id: T1, kind: 'text', key: 'chleb', data: { title: 'Chleb, który daje życie', project: P, summary: 'Stary opis.', konspekt: 'Stary konspekt.', kinds: ['homily'],
    plan: [{ id: 'p1', text: 'Głód' }, { id: 'p2', text: 'Chleb' }, { id: 'p3', text: 'Dar' }],
    materials: [{ id: 'm1', kind: 'link', label: 'Katecheza', url: 'https://example.org/a' }], body: 'Wstęp {point=p2} i dalej.' } },
  { id: D2404, kind: 'delivery', data: { texts: [T1], date: '2024-04-24', place: 'Kraków',
    corrections: [{ id: 'p9dcfd', at: '03:10', was: 'Mojżesz', right: 'Eliasz' }, { id: 'p1aaaa', at: '05:00', was: 'raz', right: 'dwa', proposed: 'yes' }],
    coverage: [{ point: 'p1', state: 'said' }, { point: 'p2', state: 'short' }, { point: 'p3', state: 'skipped' }] } },
  { id: TDUP, kind: 'text', data: { title: 'Chleb, który daje życie (Zapis)', origin: 'own', materials: [{ id: 'm1', kind: 'link', label: 'Nagranie parafii', url: 'https://example.org/b' }], improve: [{ id: 'n1', kind: 'add', text: 'Dodać przykład', proposed: 'yes' }] } },
  { id: DDUP, kind: 'delivery', data: { texts: [TDUP], date: '2024-04-25', place: 'Kraków' } },
  { id: TPUB, kind: 'text', data: { title: 'Opublikowane kazanie', kinds: ['homily'] } }
]);

/* -- 1. one correction out ------------------------------------------------------------------------------------------------------- */
{
  const s = fixture();
  const p = plan([{ kind: 'delivery', id: D2404, data: { corrections: [{ id: 'p9dcfd', remove: true }] } }], s);
  const d = p.drafts.find((x) => x.id === D2404);
  ok(d !== undefined, '1: the delivery changes');
  eq(d.data.corrections.map((c) => c.id), ['p1aaaa'], '1: only p9dcfd is gone');
  eq(d.data.coverage.length, 3, '1: other lists stay');
  ok(has(groupLines(p, 'removed'), 'Eliasz') || has(groupLines(p, 'removed'), 'Mojżesz'), '1: the preview lists the removed correction under Removed');
  ok(p.removalLines.length === 1, '1: one removal by name');
  const id = run(s, p);
  eq(s.own(D2404).data.corrections.map((c) => c.id), ['p1aaaa'], '1: saved');
  /* the same document again: nothing */
  const again = plan([{ kind: 'delivery', id: D2404, data: { corrections: [{ id: 'p9dcfd', remove: true }] } }], s);
  eq(again.drafts.length, 0, '1: a second import changes nothing');
  ok(has(again.lines, 'already imported') && has(again.lines, 'already removed'), '1: and says so');
  /* pieces of a work whose materials carry no ids in the document: the second time they are as they were, and counted so */
  const pieces = [{ kind: 'node', key: 'piece-1', data: { project: P, order: 1, materials: [{ kind: 'note', label: 'As sung' }] } }];
  run(s, plan(pieces, s));
  const twiceSaid = plan(pieces, s);
  ok(twiceSaid.drafts.length === 0 && / 0\D+ 0\D+ 1\D*$/.test(twiceSaid.lines[0]), `1: what is as it was is not counted as changed (${twiceSaid.lines[0]})`);
  /* undo */
  const u = undo(s, id);
  eq(u.conflicts.length, 0, '1: no conflict');
  eq(s.own(D2404).data.corrections.map((c) => c.id), ['p9dcfd', 'p1aaaa'], '1: undo brings the correction back');
}

/* -- 2. the empty node to the trash, and back ------------------------------------------------------------------------------------- */
{
  const s = fixture();
  const p = plan([{ kind: 'node', id: NODE5, remove: true }], s);
  eq(p.remove, [NODE5], '2: the node is removed');
  ok(has(groupLines(p, 'removed'), 'V Niedziela Wielkiego Postu'), '2: listed under Removed');
  run(s, p);
  ok(s.own(NODE5) === undefined, '2: gone from the archive');
  const t = TR.trashOf(s.all());
  eq(t.length, 1, '2: one trash entry');
  eq([t[0].entry.id, t[0].entry.kind, t[0].reason, t[0].entry.data.title], [NODE5, 'node', 'import', 'V Niedziela Wielkiego Postu'], '2: the node whole in the trash');
  ok(TR.daysLeft(t[0], new Date('2026-12-30T10:00:00Z')) === 23 && TR.expired(t, new Date('2027-01-23T10:00:00Z')).length === 1, '2: 30 days');
  /* removing it again: already in the trash, no warning */
  const again = plan([{ kind: 'node', id: NODE5, remove: true }], s);
  ok(again.remove.length === 0 && has(again.lines, 'already in the trash') && !again.warnings.some((w) => w.includes(NODE5)), '2: a second removal says it is in the trash');
  /* restore under its own id — the save refuses a wrong tombstone version */
  const back = TR.restorePlan(t, (id) => s.own(id) !== undefined);
  s.save(back.inputs, back.remove);
  eq([s.own(NODE5)?.data.parent, s.own(NODE5)?.version], [N0, 3], '2: restored with its id, parent and the version above the tombstone');
  eq(TR.trashOf(s.all()).length, 0, '2: the trash entry is gone');
  /* a node with children stays */
  const parent = plan([{ kind: 'node', id: N0, remove: true }], s);
  ok(parent.remove.length === 0 && parent.warnings.some((w) => w.includes('Niedziele')), '2: a node with children is not removed');
}

/* -- 3. merge a Zapis duplicate ----------------------------------------------------------------------------------------------------- */
{
  const s = fixture();
  const p = plan([{ kind: 'text', id: TDUP, mergeInto: '@chleb' }], s);
  eq(p.remove, [TDUP], '3: the duplicate goes');
  eq(p.drafts.find((d) => d.id === DDUP)?.data.texts, [T1], '3: its delivery moves to the original');
  const orig = p.drafts.find((d) => d.id === T1);
  eq(orig.data.materials.map((m) => m.label), ['Katecheza', 'Nagranie parafii'], '3: its material joins the original (fresh id)');
  ok(new Set(orig.data.materials.map((m) => m.id)).size === 2, '3: item ids stay unique');
  eq(orig.data.improve?.map((n) => n.text), ['Dodać przykład'], '3: its notes join the original');
  ok(orig.data._merged.includes(TDUP.toLowerCase()), '3: the duplicate id leads to the original');
  ok(has(groupLines(p, 'moved'), 'merged into'), '3: the preview lists the merge under Moved');
  ok(!p.warnings.some((w) => w.includes('still has')), '3: the moved delivery does not block the removal');
  const id = run(s, p);
  eq(TR.trashOf(s.all())[0]?.reason, 'merge', '3: in the trash as merged');
  eq(TR.trashOf(s.all())[0]?.mergedInto, T1, '3: with the original');
  const again = plan([{ kind: 'text', id: TDUP, mergeInto: '@chleb' }], s);
  ok(again.drafts.length === 0 && has(again.lines, 'already merged'), '3: a second merge changes nothing');
  undo(s, id);
  eq(s.own(DDUP)?.data.texts, [TDUP], '3: undo: the delivery is back with the duplicate');
  eq(s.own(T1)?.data.materials.length, 1, '3: undo: the original lost the moved material');
  ok(s.own(T1)?.data._merged === undefined, '3: undo: no merge mark');
  ok(s.own(TDUP)?.data.title.includes('Zapis'), '3: undo: the duplicate is back');
}

/* -- 4. replace a whole list -------------------------------------------------------------------------------------------------------- */
{
  const s = fixture();
  const p = plan([{ kind: 'delivery', id: D2404, data: { 'coverage$': 'replace', coverage: [{ point: 'p1', state: 'said', at: '01:00' }] } }], s);
  eq(p.drafts[0].data.coverage, [{ point: 'p1', state: 'said', at: '01:00' }], '4: the coverage is the given list');
  ok(has(groupLines(p, 'replaced'), 'coverage'), '4: listed under Replaced lists');
  ok(!p.warnings.some((w) => w.includes('coverage$')), '4: "$" is an instruction, not a field');
  /* a merging list: checked corrections stay */
  const q = plan([{ kind: 'delivery', id: D2404, data: { 'corrections$': 'replace', corrections: [{ at: '07:00', was: 'trzy', right: 'cztery' }] } }], s);
  eq(q.drafts[0].data.corrections.map((c) => c.was), ['Mojżesz', 'trzy'], '4: the checked correction stays, the unchecked one goes');
  ok(q.warnings.some((w) => w.includes('verdict')), '4: with a warning');
  /* without "replace" the corrections merge (what is stored stays) */
  const m = plan([{ kind: 'delivery', id: D2404, data: { corrections: [{ at: '07:00', was: 'trzy', right: 'cztery' }] } }], s);
  eq(m.drafts[0].data.corrections.length, 3, '4: without replace nothing is lost');
  /* the board: "groups$" inside board */
  s.save([{ id: T1, kind: 'text', key: 'chleb', data: { ...s.own(T1).data, board: { groups: [{ id: 'g1', title: 'Głód', points: ['p1'] }, { id: 'g2', title: 'Dar', points: ['p3'] }] } } }]);
  const b = plan([{ kind: 'text', id: T1, data: { board: { 'groups$': 'replace', groups: [{ id: 'g2', title: 'Dar', points: ['p3'] }] } } }], s);
  eq(b.drafts[0].data.board.groups.map((g) => g.id), ['g2'], '4: the board groups are the given list');
  const bi = plan([{ kind: 'text', id: T1, data: { board: { groups: [{ id: 'g1', remove: true }] } } }], s);
  eq(bi.drafts[0].data.board.groups.map((g) => g.id), ['g2'], '4: one board group out');
}

/* -- 5. undo after a later manual edit ------------------------------------------------------------------------------------------------ */
{
  const s = fixture();
  const p = plan([{ kind: 'text', id: T1, data: { summary: 'Nowy opis z importu.', konspekt: 'Nowy konspekt.' } }, { kind: 'text', key: 'nowy-tekst', data: { title: 'Nowy tekst', project: P } }], s);
  const id = run(s, p);
  const made = s.ownByKey('nowy-tekst');
  ok(made !== undefined, '5: a new text');
  /* the author edits the summary afterwards (by hand) */
  s.save([{ id: T1, kind: 'text', key: 'chleb', data: { ...s.own(T1).data, summary: 'Opis poprawiony ręcznie.' } }]);
  const asked = UN.planUndo(UN.undoItemsIn(UN.importRuns(s.all()).find((r) => r.importId === id).logs), s.all());
  eq(asked.conflicts.map((c) => [c.id, c.fields]), [[T1, ['summary']]], '5: the edited field is a conflict');
  eq(asked.saves[0].data.konspekt, 'Stary konspekt.', '5: the untouched field comes back at once');
  eq(asked.saves[0].data.summary, 'Opis poprawiony ręcznie.', '5: the later edit stays by default');
  eq(asked.toTrash.map((e) => e.id), [made.id], '5: the created text goes to the trash');
  const taken = UN.planUndo(UN.undoItemsIn(UN.importRuns(s.all()).find((r) => r.importId === id).logs), s.all(), new Map([[T1, 'old']]));
  eq(taken.saves[0].data.summary, 'Stary opis.', '5: "take the old value" restores it');
  undo(s, id, new Map([[T1, 'old']]));
  eq([s.own(T1).data.summary, s.own(T1).data.konspekt], ['Stary opis.', 'Stary konspekt.'], '5: undone');
  ok(s.ownByKey('nowy-tekst') === undefined && TR.trashOf(s.all()).some((x) => x.reason === 'undo' && x.title === 'Nowy tekst'), '5: the created text is in the trash, restorable');
  ok(UN.importRuns(s.all()).find((r) => r.importId === id).undoneAt !== '', '5: the import is marked undone');
  /* an unchanged (aiUnchecked) mark from the import goes back too */
  ok(s.own(T1).data.aiUnchecked === undefined, '5: the AI mark of the import is gone with it');
}

/* -- 6. refused: published, with deliveries, a project with nodes ------------------------------------------------------------------- */
{
  const s = fixture();
  const p = plan([{ kind: 'text', id: TPUB, remove: true }], s, { published: (id) => id === TPUB });
  ok(p.remove.length === 0 && p.warnings.some((w) => w.includes('published')), '6: a published text is never removed');
  const d = plan([{ kind: 'text', id: T1, remove: true }], s);
  ok(d.remove.length === 0 && d.warnings.some((w) => w.includes('still has 1 delivery')), '6: a text with a delivery is not removed');
  const both = plan([{ kind: 'text', id: TDUP, remove: true }, { kind: 'delivery', id: DDUP, remove: true }], s);
  eq([...both.remove].sort(), [TDUP, DDUP].sort(), '6: with its delivery in the same import it is');
  const moved = plan([{ kind: 'text', id: TDUP, remove: true }, { kind: 'delivery', id: DDUP, data: { texts: ['@chleb'] } }], s);
  eq(moved.remove, [TDUP], '6: or with its delivery moved');
  ok(has(groupLines(moved, 'moved'), 'moved from'), '6: the preview says moved from … to …');
  eq(moved.changes.find((c) => c.id === DDUP)?.change, 'moved', '6: the record says moved');
  const proj = plan([{ kind: 'project', id: P, remove: true }], s);
  ok(proj.remove.length === 0 && proj.warnings.some((w) => w.includes('nodes')), '6: a project with nodes and texts is not removed');
  const acc = archive([{ id: T1, kind: 'text', data: { title: 'Przyjęty', review: 'accepted' } }]);
  ok(plan([{ kind: 'text', id: T1, remove: true }], acc).remove.length === 0, '6: an accepted entry is not removed');
}

/* -- +: references, plan points, check_import, app kinds ------------------------------------------------------------------------------ */
{
  const s = fixture();
  /* a text that a node points to: listed, cleared only with clearRefs */
  const t3 = uid();
  s.save([{ id: t3, kind: 'text', data: { title: 'Bez wygłoszeń' } }, { id: NT, kind: 'node', data: { ...s.own(NT).data, text: t3 } }]);
  const listed = plan([{ kind: 'text', id: t3, remove: true }], s);
  ok(has(groupLines(listed, 'removed'), 'still points to it'), '+: a dangling reference is listed');
  ok(listed.drafts.length === 0, '+: and not cleared');
  const cleared = plan([{ kind: 'text', id: t3, remove: true, clearRefs: true }], s);
  ok(cleared.drafts.find((d) => d.id === NT)?.data.text === undefined, '+: clearRefs clears node.text');
  ok(has(groupLines(cleared, 'removed'), 'cleared in'), '+: and says so');
  /* a plan point still used: removed with a warning that lists the uses; a block point never */
  const pt = plan([{ kind: 'text', id: T1, data: { plan: [{ id: 'p2', remove: true }] } }], s);
  eq(pt.drafts[0].data.plan.map((x) => x.id), ['p1', 'p3'], '+: the point is removed, the plan stays');
  const w = pt.warnings.find((x) => x.includes('p2')) ?? '';
  ok(w.includes('coverage') && w.includes('marker'), '+: the warning lists coverage and the article marker');
  const bp = plan([{ kind: 'text', id: T1, data: { plan: [{ id: 'z5/t3', remove: true }] } }], s);
  ok(bp.drafts.length === 0 && bp.warnings.some((x) => x.includes('included block')), '+: a point of an included block is never removed');
  /* entries made by the app are not read */
  const app = plan([{ kind: 'trash', data: { title: 'x' } }], s);
  ok(app.drafts.length === 0 && app.warnings.some((x) => x.includes('made by the app')), '+: a trash entry in a document is skipped');
  /* an item to remove from an entry that does not exist: no empty entry is made */
  const ghost = plan([{ kind: 'delivery', id: uid(), data: { corrections: [{ id: 'p1', remove: true }] } }], s);
  ok(ghost.drafts.length === 0 && ghost.warnings.some((x) => x.includes('no such entry')), '+: nothing made from a removal on nothing');
  /* check_import against an empty state */
  const check = await X.checkScriptorium({ format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'node', id: NODE5, remove: true }, { kind: 'delivery', id: D2404, data: { corrections: [{ id: 'p9dcfd', remove: true }] } }, { kind: 'text', id: TDUP, mergeInto: '@chleb' }] });
  eq(check.removals?.length, 3, '+: check_import lists every removal');
  ok((check.note ?? '').includes('judged in the app'), '+: and says they are judged in the app');
  ok(!(check.warnings ?? []).some((x) => x.includes('not found') || x.includes(NODE5)), '+: without "unknown" warnings');
  /* the import record carries the undo; logs without a project too */
  const p = plan([{ kind: 'delivery', id: D2404, data: { place: 'Wadowice' } }], s);
  const logs = X.importLogs(p.changes, 'at', { importId: 'imp', items: X.planUndoItems(p, (id) => s.own(id), new Map()) });
  ok(logs.length === 1 && logs[0].data.project === undefined && logs[0].data.undo[0].before.place === 'Kraków', '+: a delivery (no project) has its record with the old value');
}

console.log(`app-scriptorium-fix-check: ${checks} passed`);
