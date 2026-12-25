/**
 * 2026-12-25 — MY NOTES AND FORGET (common goal, Library & Scriptorium package 5), in the browser half, without a browser and
 * without the service: the service is a `fetch` in memory that understands the routes of Library.cs / Library.Batch.cs /
 * Library.Notes.cs (list, entries since, save one, save many, forget with its marks). Every request body is kept.
 * The service half (every refusal, nothing left in any table or file) is `backend/Api.Tests/NotesChecks.cs`.
 *
 *   lists       my notes and unknown kinds never reach a list; the notes row stays apart (`notesRowOf`)
 *   readable    a note's text and its real kind never leave the browser: the row says `note`, everything else is sealed
 *   apart       `openNotes()` is not in `loadedStores()`, has no neighbours, is never moved, makes no AI copy; another device opens it
 *   snapshot    the snapshot builder refuses my notes, even when asked for them
 *   own keys    `createNotes` asks nothing of the service while the account has no keys of its own
 *   forget      the plan (trash entries, import logs, files nobody else names), one call, local drop, a mark that clears another device
 *   sign out    `forgetLibraries()` clears my notes with the others
 *
 *   node scripts/app-notes-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'http://notes.test';
const workspace = await mkdtemp(join(tmpdir(), 'app-notes-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { LibraryStore, loadedStores, openNotes, forgetLibraries, storeOf } from '${app}library/libraryStore';
export { loadLibraries, notesRowOf, isNotesLibrary, shownLibraryRow, libraryKindOf, createNotes, createLibrary, NOTE_ROW_KIND } from '${app}library/library';
export { planForget } from '${app}library/forget';
export { snapshotDoc, snapshotTextObjects } from '${app}aiAccess/aiSnapshot';
export { t } from '${app}core/i18n';
`);
await build({
  entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) }
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'e.js')).href);

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };

/* -- Made-up ids and words (nothing from real data) ------------------------------------------------------------------------- */
const AREA = '01a0f4c1-0000-7aaa-8000-00000000a001';
const NOTES = '01a0f4c1-0000-7aaa-8000-00000000b001';
const BOOKS = '01a0f4c1-0000-7aaa-8000-00000000b002';
const FUTURE = '01a0f4c1-0000-7aaa-8000-00000000b003';
const WRITING = '01a0f4c1-0000-7aaa-8000-00000000b004';
const MARKER = 'Zebra-Lantern-7731';
const REAL_KIND = 'thought';
const row = (libraryId, kind) => ({ libraryId, areaId: AREA, epoch: 2, nameSealed: 'AA', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', entries: 0, published: 0, writes: true, kind });

/* -- The service in memory ------------------------------------------------------------------------------------------------- */
const server = {
  libraries: [row(BOOKS, 'books'), row(NOTES, 'notes'), row(FUTURE, 'hologram'), row(WRITING, 'writing')],
  rows: new Map(), versions: new Map(), files: new Set(), marks: new Map(), bodies: [], requests: [], clock: Date.parse('2026-12-25T08:00:00Z')
};
const now = () => new Date(server.clock += 1000).toISOString();
const libOf = (lib) => { if (!server.rows.has(lib)) server.rows.set(lib, new Map()); return server.rows.get(lib); };
const keep = (lib, r) => {
  const was = libOf(lib).get(r.entryId);
  if (was !== undefined) server.versions.set(`${lib}:${r.entryId}:${was.version}`, was);
  const at = now();
  const next = { entryId: r.entryId, kind: r.kind, epoch: r.epoch, sealed: r.sealed, version: (was?.version ?? 0) + 1, createdAt: was?.createdAt ?? at, updatedAt: at, deletedAt: null, publishedAt: null, publishedAs: null };
  libOf(lib).set(r.entryId, next);
  return next;
};
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  const path = u.pathname;
  const method = init.method ?? 'GET';
  const body = typeof init.body === 'string' ? init.body : '';
  server.requests.push(`${method} ${path}`);
  server.bodies.push(`${method} ${u.pathname}${u.search} ${body}`);
  let m;
  if (path === '/workspace/libraries' && method === 'GET') return Response.json({ libraries: server.libraries });
  if (path === '/workspace/libraries' && method === 'POST') return Response.json({ libraryId: JSON.parse(body).libraryId });
  if ((m = /^\/workspace\/library\/([^/]+)\/entries$/.exec(path)) && method === 'GET') {
    const since = u.searchParams.get('since');
    const all = [...libOf(m[1]).values()].filter((r) => since === null || r.updatedAt >= since || (r.deletedAt ?? '') >= since);
    /* The marks of forgotten entries: every mark from the since-day on, without a kind and with only the day (Library.Notes.cs). */
    const sinceDay = since === null ? null : since.slice(0, 10);
    const marks = since === null ? [] : [...server.marks.entries()].filter(([k, day]) => k.startsWith(`${m[1]}:`) && day >= sinceDay)
      .map(([k, day]) => ({ entryId: k.split(':')[1], kind: 'gone', epoch: 1, sealed: null, version: 0, createdAt: `${day}T00:00:00Z`, updatedAt: `${day}T00:00:00Z`, deletedAt: `${day}T00:00:00Z`, publishedAt: null, publishedAs: null }));
    return Response.json({ now: now(), entries: [...all, ...marks] });
  }
  if ((m = /^\/workspace\/library\/([^/]+)\/entry\/([^/]+)$/.exec(path)) && method === 'PUT') {
    const b = JSON.parse(body);
    if (m[1] === NOTES && b.kind !== 'note') return Response.json({ error: 'W notatkach każdy wpis ma ten sam rodzaj.' }, { status: 400 });
    const done = keep(m[1], { entryId: m[2], ...b });
    return Response.json({ entryId: m[2], version: done.version, updatedAt: done.updatedAt });
  }
  if ((m = /^\/workspace\/library\/([^/]+)\/entries\/save$/.exec(path)) && method === 'POST') {
    const b = JSON.parse(body);
    if (m[1] === NOTES && b.entries.some((r) => r.kind !== 'note')) return Response.json({ error: 'W notatkach każdy wpis ma ten sam rodzaj.' }, { status: 400 });
    return Response.json({ entries: b.entries.map((r) => { const done = keep(m[1], r); return { entryId: r.entryId, version: done.version, updatedAt: done.updatedAt }; }) });
  }
  if ((m = /^\/workspace\/library\/([^/]+)\/forget$/.exec(path)) && method === 'POST') {
    const b = JSON.parse(body);
    const rows = libOf(m[1]);
    for (const w of b.rewrite) if (rows.get(w.entryId)?.version !== w.version) return Response.json({ error: 'stale', verdict: 'stale' }, { status: 409 });
    const day = new Date(server.clock).toISOString().slice(0, 10);
    for (const id of b.entries) {
      rows.delete(id);
      for (const k of [...server.versions.keys()]) if (k.startsWith(`${m[1]}:${id}:`)) server.versions.delete(k);
      server.marks.set(`${m[1]}:${id}`, day);
    }
    for (const w of b.rewrite) {
      for (const k of [...server.versions.keys()]) if (k.startsWith(`${m[1]}:${w.entryId}:`)) server.versions.delete(k);
      const was = rows.get(w.entryId);
      rows.set(w.entryId, { ...was, kind: w.kind, epoch: w.epoch, sealed: w.sealed, version: was.version + 1, updatedAt: now() });
    }
    let files = 0;
    for (const f of b.files) if (server.files.delete(f)) files += 1;
    return Response.json({ forgotten: b.entries.length, files, rewritten: b.rewrite.length });
  }
  return new Response(null, { status: 404 });
};

const key = crypto.getRandomValues(new Uint8Array(32));
const withKeys = (s) => {
  s.useKeys(async (_area, epochs) => new Map(epochs.filter((e) => e === 2).map((e) => [e, key])));
  s.writeKey = async () => ({ epoch: 2, key });
  return s;
};
const ring = {};

/* == 1. Lists ============================================================================================================== */
{
  const listed = await X.loadLibraries();
  eq(listed.libraries.map((r) => r.libraryId), [BOOKS, WRITING], 'lists: only shown kinds — my notes and an unknown kind ("hologram") are not shown at all');
  eq(X.notesRowOf(AREA)?.libraryId, NOTES, 'lists: the notes row is kept apart for its area');
  ok(X.isNotesLibrary(NOTES) && !X.isNotesLibrary(BOOKS), 'lists: a notes collection is known as such');
  eq([X.shownLibraryRow({ kind: 'books' }), X.shownLibraryRow({}), X.shownLibraryRow({ kind: 'notes' }), X.shownLibraryRow({ kind: 'hologram' })], [true, true, false, false],
    'lists: a row without a kind (before 0110) is a library; notes and unknown kinds are not shown');
}

/* == 2. Nothing readable leaves the browser ================================================================================= */
const notes = withKeys(X.openNotes(ring, AREA));
const NOTE_ID = '01a0f4c1-0000-7aaa-8000-00000000c001';
const NOTE_2 = '01a0f4c1-0000-7aaa-8000-00000000c002';
const NOTE_3 = '01a0f4c1-0000-7aaa-8000-00000000c003';
{
  ok(notes !== null && notes.isNotes && notes.libraryId === NOTES, 'apart: openNotes opens the notes collection of the personal area');
  ok(X.openNotes(ring, AREA) === notes, 'apart: the same store while signed in');
  await notes.sync();
  ok(notes.loaded, 'apart: it syncs');
  const before = server.bodies.length;
  const saved = await notes.save({ id: NOTE_ID, kind: REAL_KIND, data: { text: `${MARKER} — something to remember`, title: `${MARKER} title` } });
  await notes.saveAll([{ id: NOTE_2, kind: 'question', data: { prompt: `${MARKER} asked twice` } }]);
  eq(saved.kind, REAL_KIND, 'readable: the store keeps the real kind');
  eq(notes.get(NOTE_2)?.kind, 'question', 'readable: also after a save of many');
  const sent = server.bodies.slice(before).join('\n');
  ok(!sent.includes(MARKER) && !sent.includes(REAL_KIND) && !sent.includes('question'), 'readable: neither the text nor the real kind appears in any request');
  eq([...server.rows.get(NOTES).values()].map((r) => r.kind), ['note', 'note'], 'readable: every row says only "note"');
  ok(!JSON.stringify([...server.rows.get(NOTES).values()]).includes(MARKER), 'readable: the service holds only sealed envelopes');
  eq(await notes.refreshAiNow(true), null, 'apart: no AI copy');
  ok(server.requests.every((r) => !r.includes('/ai')), 'apart: nothing went to an AI route');
  ok(!X.loadedStores().includes(notes), 'apart: my notes are not among loadedStores()');
  eq(notes.peers().length, 0, 'apart: no neighbours (no links, no keys across)');
  const books = withKeys(X.storeOf(ring, { libraryId: BOOKS, areaId: AREA }));
  await books.sync();
  ok(X.loadedStores().includes(books) && !X.loadedStores().includes(notes), 'apart: a library is listed, my notes are not');
  ok(books.search(MARKER).length === 0 && books.get(NOTE_ID) === undefined, 'apart: search and links from another collection do not meet a note');
  const moved = await rejects(notes.moveTo(NOTE_ID, books));
  const movedIn = await rejects(books.moveTo(NOTE_ID, notes));
  ok(moved !== null && movedIn !== null && server.requests.every((r) => !r.includes('/move')), 'apart: never moved out or in, nothing sent');
  /* Another device of the same person opens what was written. */
  const other = withKeys(new X.LibraryStore(ring, { libraryId: NOTES, areaId: AREA }, 'notes'));
  await other.sync();
  eq(other.get(NOTE_ID)?.kind, REAL_KIND, 'apart: another device opens a note with its real kind');
  ok(String(other.get(NOTE_ID)?.data.text).includes(MARKER), 'apart: and its text');
  const plain = withKeys(new X.LibraryStore(ring, { libraryId: NOTES, areaId: AREA }));
  await plain.sync();
  eq(plain.all().length, 0, 'apart: a store that does not know it is my notes opens nothing (the row kind does not fit)');
  const refused = await rejects(fetch(`${API}/workspace/library/${NOTES}/entry/${NOTE_ID}`, { method: 'PUT', body: JSON.stringify({ kind: REAL_KIND, epoch: 2, sealed: 'AA', version: 1 }) }).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); }));
  ok(refused !== null, 'apart: (the played service) refuses a row with another kind');
  globalThis.__other = other;
}

/* == 3. The snapshot builder refuses ======================================================================================== */
{
  const asBooks = [{ store: notes, kind: 'books', name: 'x' }];
  const e1 = await rejects(Promise.resolve().then(() => X.snapshotDoc(asBooks, NOTES, '2026-12-25T00:00:00Z')));
  ok(e1 !== null && e1.message === X.t('aiAccess.snap.notesNever'), 'snapshot: refused for the notes store, even under another kind');
  const disguised = withKeys(new X.LibraryStore(ring, { libraryId: NOTES, areaId: AREA }));
  const e2 = await rejects(Promise.resolve().then(() => X.snapshotDoc([{ store: disguised, kind: 'books', name: 'x' }], NOTES, '2026-12-25T00:00:00Z')));
  ok(e2 !== null && e2.message === X.t('aiAccess.snap.notesNever'), 'snapshot: refused for the notes collection by its id, whatever store asks');
  const e3 = await rejects(X.snapshotTextObjects(asBooks, NOTES));
  ok(e3 !== null, 'snapshot: the text objects are refused too');
  const books = X.storeOf(ring, { libraryId: BOOKS, areaId: AREA });
  const doc = X.snapshotDoc([{ store: books, kind: 'books', name: 'x' }], BOOKS, '2026-12-25T00:00:00Z');
  ok(doc.library === BOOKS, 'snapshot: an ordinary library still has its copy');
}

/* == 4. Own keys ============================================================================================================ */
{
  const before = server.requests.length;
  const e = await rejects(X.createNotes(ring, AREA));
  ok(e !== null && e.message === X.t('libraryData.notes.noOwnKeys'), 'own keys: createNotes is refused while the account has no keys of its own');
  const e2 = await rejects(X.createLibrary(ring, AREA, 'x', 'notes'));
  ok(e2 !== null && server.requests.length === before, 'own keys: also through createLibrary — and nothing was asked of the service');
}

/* == 5. Forget =============================================================================================================== */
{
  /* The plan, pure: an entry with a file, a trash entry holding another entry and its files, two import logs. */
  const F1 = { file: 'f-1', name: 'a.mp3' }, F2 = { file: 'f-2', name: 'b.mp3' }, F3 = { file: 'f-3', name: 'c.mp3' };
  const A = { id: 'a', kind: 'delivery', data: { recordings: [{ id: 'r', file: F1 }] } };
  const B = { id: 'b', kind: 'delivery', data: { recordings: [{ id: 'r', file: F3 }] } };
  const keepsF3 = { id: 'k', kind: 'delivery', data: { recordings: [{ id: 'r', file: F3 }] } };
  const T = { id: 't', kind: 'trash', data: { title: 'C', removedAt: '2026-12-20', reason: 'import', entry: { id: 'c', kind: 'text', data: {}, version: 2 }, files: [{ file: F2 }] } };
  const L1 = { id: 'l1', kind: 'importlog', data: { at: '2026-12-20', importId: 'i', changes: [{ id: 'a', change: 'new' }, { id: 'k', change: 'new' }], undo: [{ id: 'a', change: 'new' }, { id: 'x', change: 'removed', trash: 't' }, { id: 'k', change: 'new' }] } };
  const L2 = { id: 'l2', kind: 'importlog', data: { at: '2026-12-21', importId: 'j', changes: [{ id: 'b', change: 'changed' }], undo: [{ id: 'b', change: 'changed' }] } };
  const filesOf = (e) => (e.data.recordings ?? []).map((r) => r.file);
  const plan = X.planForget([A, B, keepsF3, T, L1, L2], ['a', 'c', 'b'], filesOf, 'lib');
  eq([...plan.entries].sort(), ['a', 'b', 'l2', 't'], 'forget plan: the entries, the trash entry holding "c", and an import log left empty');
  eq(plan.files.map((f) => f.file).sort(), ['f-1', 'f-2'], 'forget plan: their files — but not one another entry still names (f-3)');
  eq(plan.rewrite.map((r) => r.id), ['l1'], 'forget plan: one import log is written again');
  eq([plan.rewrite[0].data.changes.map((c) => c.id), plan.rewrite[0].data.undo.map((c) => c.id)], [['k'], ['k']], 'forget plan: without every line naming a forgotten entry or its trash entry');
  eq(X.planForget([A], ['nope'], filesOf, 'lib').entries.length, 0, 'forget plan: an unknown id plans nothing');
  const foreign = X.planForget([{ id: 'a', kind: 'delivery', data: { recordings: [{ id: 'r', file: { file: 'f-9', library: 'elsewhere' } }] } }], ['a'], filesOf, 'lib');
  eq(foreign.files.length, 0, 'forget plan: a file of another collection is not deleted from here');

  /* In the store, against the played service: a note and an import log that names it. */
  const LOG = '01a0f4c1-0000-7aaa-8000-00000000c009';
  await notes.save({ id: LOG, kind: 'importlog', data: { at: '2026-12-25', importId: 'q', changes: [{ id: NOTE_ID, change: 'new', title: 'n' }, { id: NOTE_2, change: 'new', title: 'm' }, { id: NOTE_3, change: 'new', title: 'o' }], undo: [{ id: NOTE_ID, change: 'new' }, { id: NOTE_2, change: 'new' }] } });
  await notes.save({ id: LOG, kind: 'importlog', data: { ...notes.get(LOG).data, at: '2026-12-25T01' } });
  ok([...server.versions.keys()].some((k) => k.includes(LOG)), 'forget: (before) the log has an earlier version on the service');
  const before = server.bodies.length;
  const done = await notes.forget([NOTE_ID]);
  eq(done.forgotten, 1, 'forget: one entry forgotten');
  const sent = server.bodies.slice(before).join('\n');
  ok(!sent.includes(MARKER) && !sent.includes(REAL_KIND), 'forget: the call carries ids and sealed envelopes only');
  ok(!server.rows.get(NOTES).has(NOTE_ID) && server.rows.get(NOTES).has(NOTE_2), 'forget: the entry left the service, the other note stayed');
  ok(![...server.versions.keys()].some((k) => k.includes(NOTE_ID) || k.includes(LOG)), 'forget: no version of it remains, nor of the rewritten log');
  eq(notes.get(NOTE_ID), undefined, 'forget: gone from this tab');
  eq(notes.get(LOG)?.data.changes.map((c) => c.id), [NOTE_2, NOTE_3], 'forget: the log here no longer names it');
  eq(notes.get(LOG)?.version, server.rows.get(NOTES).get(LOG).version, 'forget: the log stands at the service\'s version');
  const other = globalThis.__other;
  ok(other.get(NOTE_ID) !== undefined, 'forget: (before) the other device still holds its copy');
  await other.sync();
  eq(other.get(NOTE_ID), undefined, 'forget: the mark clears it on the other device at the next sync');
  eq(other.get(LOG)?.data.changes.map((c) => c.id), [NOTE_2, NOTE_3], 'forget: and the other device gets the rewritten log');
  const markRow = (await (await fetch(`${API}/workspace/library/${NOTES}/entries?light=1&since=2026-12-25T00:00:00Z`)).json()).entries.find((r) => r.entryId === NOTE_ID);
  ok(markRow.kind === 'gone' && markRow.sealed === null && /T00:00:00Z$/.test(markRow.deletedAt), 'forget: the mark has no kind of its own and only the day');
  /* A stale log: the service refuses the whole call, nothing changes here. */
  server.rows.get(NOTES).get(LOG).version += 5;
  const stale = await rejects(notes.forget([NOTE_2]));
  ok(stale !== null && server.rows.get(NOTES).has(NOTE_2), 'forget: a log changed elsewhere refuses the whole call, nothing is forgotten');
}

/* == 6. Signing out ========================================================================================================== */
{
  X.forgetLibraries();
  eq(X.openNotes(ring, AREA), null, 'sign out: my notes are cleared with the others (no row, no store)');
  eq(X.loadedStores().length, 0, 'sign out: no store is left');
  await X.loadLibraries();
  const again = X.openNotes(ring, AREA);
  ok(again !== null && again !== notes && again.all().length === 0, 'sign out: after signing in again it is a fresh, empty store');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-notes-check: ${checks} checks passed`);
