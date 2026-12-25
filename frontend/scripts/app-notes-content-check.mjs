/**
 * 2026-12-25 — WHAT I KNOW ABOUT PEOPLE (Cogita package 3, `src/app/cogita/notes/`), in the browser half, without a browser
 * and without the service: a stand-in for where my notes lie (`setNotesSource`) over the real `LibraryStore` in notes mode,
 * and a `fetch` in memory that understands the routes of the libraries (list, entries since, save one, save many, forget).
 * The store's own rules (a note's row says `note`, forgetting with its marks) are `app-notes-check.mjs`.
 *
 *   own keys    without keys of its own the account has no notes: the two places stay away, nothing is asked of the service
 *   done when   „brother of the organist, wants to marry in June" written in the window, connected with the organist by my own
 *               word (the way back asked once, known from then on), found from both sides, `search("June")` finds him,
 *               „Osoby" gets the line and the words, „last contact" a line — not when others may see (folded)
 *   two entries of one person shown together and made one; notes from before taken over (the old text goes only on yes);
 *               own fields; forgetting a person with every connection towards them
 *   nowhere     no other list, search (Ctrl K sources, the open libraries), snapshot, export of a base, world map, „points
 *               here" or `loadedStores()` holds any of it; the service sees only sealed rows; no module but the person window
 *               imports it
 *
 *   node scripts/app-notes-content-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'http://notes-content.test';
const workspace = await mkdtemp(join(tmpdir(), 'app-notes-content-'));
const entry = join(workspace, 'entry.ts');
const src = join(process.cwd(), 'src/').replace(/\\/g, '/');
const app = `${src}app/`;
await writeFile(entry, `
export { LibraryStore, loadedStores, openNotes, storeOf, forgetLibraries } from '${app}library/libraryStore';
export { loadLibraries, notesRowOf } from '${app}library/library';
export { pointsAt, textsAbout } from '${app}library/pointsAt';
export { snapshotDoc } from '${app}aiAccess/aiSnapshot';
export { CogitaLibrary } from '${app}cogita/store';
export { readKind } from '${app}cogita/schema';
export { exportCourse } from '${app}cogita/json';
export { worldInputOf } from '${app}cogita/worldmap/wmInput';
export { libraryHits } from '${app}cogita/search';
export { searchSources, askSources } from '${app}shell/searchSources';
import '${app}shell/searchSourcesAll';
export { setNotesSource, notesLib, notesLibNow } from '${app}cogita/notes/notesSource';
export { personNotes, dataOf } from '${app}cogita/notes/personNotes';
export { knownBack, STARTING_KINDS } from '${app}cogita/notes/notesModel';
import '${app}cogita/notes/NotesPlaces';
export { personSections, foldedAtFirst } from '${app}people/sections';
export { traceSources } from '${app}people/traces';
export { personLines } from '${app}people/peopleList';
export { openPerson, closeSheet } from '${app}people/personStore';
export { refKey } from '${app}people/refs';
export { t } from '${app}core/i18n';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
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
const id = (n) => `01a0f4c1-0000-7aaa-8000-${String(n).padStart(12, '0')}`;
const AREA = id(0xa001);
const NOTES = id(0xb001);
const BASE = id(0xb002);
const TOWER = id(0xc001);
const TOWER_KIND = id(0xc002);
const GROUP = id(0xa002);
const person = (n) => ({ kind: 'person', id: id(0xd000 + n) });
const JAN = person(1), ORGANIST = person(2), PIOTR = person(3), NEIGHBOUR = person(4);
const CONTACT = { kind: 'contact', id: id(0xe001) };
const key = (r) => `${r.kind}:${r.id}`;
const NEEDLES = ['brother of the organist', 'marry in June', 'sacristy', 'Feast day', 'lent me a ladder', 'prefers mornings', 'third floor'];
const holds = (value) => { const s = JSON.stringify(value) ?? ''; return NEEDLES.filter((n) => s.includes(n)); };
const row = (libraryId, kind) => ({ libraryId, areaId: AREA, epoch: 2, nameSealed: 'AA', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', entries: 0, published: 0, writes: true, kind });

/* -- The service in memory ------------------------------------------------------------------------------------------------- */
const server = { libraries: [row(BASE, 'knowledge')], rows: new Map(), versions: new Map(), bodies: [], requests: [], clock: Date.parse('2026-12-25T08:00:00Z') };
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
  if ((m = /^\/workspace\/library\/([^/]+)\/entries$/.exec(path)) && method === 'GET') {
    const since = u.searchParams.get('since');
    return Response.json({ now: now(), entries: [...libOf(m[1]).values()].filter((r) => since === null || r.updatedAt >= since) });
  }
  if ((m = /^\/workspace\/library\/([^/]+)\/entry\/([^/]+)$/.exec(path)) && method === 'PUT') {
    const b = JSON.parse(body);
    if (m[1] === NOTES && b.kind !== 'note') return Response.json({ error: 'notes: one kind' }, { status: 400 });
    const done = keep(m[1], { entryId: m[2], ...b });
    return Response.json({ entryId: m[2], version: done.version, updatedAt: done.updatedAt });
  }
  if ((m = /^\/workspace\/library\/([^/]+)\/entries\/save$/.exec(path)) && method === 'POST') {
    const b = JSON.parse(body);
    if (m[1] === NOTES && b.entries.some((r) => r.kind !== 'note')) return Response.json({ error: 'notes: one kind' }, { status: 400 });
    return Response.json({ entries: b.entries.map((r) => { const done = keep(m[1], r); return { entryId: r.entryId, version: done.version, updatedAt: done.updatedAt }; }) });
  }
  if ((m = /^\/workspace\/library\/([^/]+)\/forget$/.exec(path)) && method === 'POST') {
    const b = JSON.parse(body);
    const rows = libOf(m[1]);
    for (const w of b.rewrite) if (rows.get(w.entryId)?.version !== w.version) return Response.json({ error: 'stale', verdict: 'stale' }, { status: 409 });
    for (const one of b.entries) {
      rows.delete(one);
      for (const k of [...server.versions.keys()]) if (k.startsWith(`${m[1]}:${one}:`)) server.versions.delete(k);
    }
    for (const w of b.rewrite) {
      const was = rows.get(w.entryId);
      rows.set(w.entryId, { ...was, kind: w.kind, epoch: w.epoch, sealed: w.sealed, version: was.version + 1, updatedAt: now() });
    }
    return Response.json({ forgotten: b.entries.length, files: 0, rewritten: b.rewrite.length });
  }
  return new Response(null, { status: 404 });
};

const secret = crypto.getRandomValues(new Uint8Array(32));
const withKeys = (s) => {
  s.useKeys(async (_area, epochs) => new Map(epochs.filter((e) => e === 2).map((e) => [e, secret])));
  s.writeKey = async () => ({ epoch: 2, key: secret });
  return s;
};
const ring = {};

/* -- The stand-in: where my notes lie, what was there before, what things are called -------------------------------------- */
let allowed = false;
let made = 0;
const before = [];
const NAMES = new Map([[key(JAN), 'Jan Example'], [key(ORGANIST), 'Anna Example'], [key(PIOTR), 'Piotr Example'], [`area:${GROUP}`, 'Choir']]);
const TARGETS = [...NAMES].map(([address, label]) => ({ address, label, kind: 'Person' }));
const opened = async () => {
  await X.loadLibraries();
  const s = X.openNotes(ring, AREA);
  if (s === null) return null;
  withKeys(s);
  await s.sync();
  return { store: s, live: () => X.openNotes(ring, AREA) === s };
};
X.setNotesSource({
  allowed: () => allowed,
  open: opened,
  async make() {
    made += 1;
    if (!server.libraries.some((r) => r.libraryId === NOTES)) server.libraries.push(row(NOTES, 'notes'));
    const o = await opened();
    if (o === null) throw new Error('not made');
    return o;
  },
  oldTexts: async () => before.map((o) => ({ ...o })),
  clearOld: async (ref, text) => {
    if (text.includes('refuse')) return false;
    const at = before.findIndex((o) => X.refKey(o.ref) === X.refKey(ref) && o.text === text);
    if (at < 0) return false;
    before.splice(at, 1);
    return true;
  },
  find: async (q) => TARGETS.filter((x) => x.label.toLowerCase().includes(q.toLowerCase())),
  names: async (addresses) => new Map(addresses.filter((a) => NAMES.has(a)).map((a) => [a, NAMES.get(a)])),
  href: () => null
});

const P = X.personNotes;
const section = (sid) => X.personSections().find((s) => s.id === sid);
const input = (refs, hint = {}) => ({ refs, where: [], hint });
const view = (sid, refs) => X.renderToStaticMarkup(X.createElement(section(sid).View, { data: null, input: input(refs) }));
const traces = (refs) => X.traceSources().find((s) => s.id === 'notes').load(refs, new AbortController().signal);
const signal = new AbortController().signal;

/* == 1. Own keys (decision 8) ============================================================================================== */
{
  ok(section('who') !== undefined && section('mine') !== undefined, 'places: both places of the person window are filled');
  ok(section('who').private === true && section('mine').private === true, 'places: both belong only to the viewer');
  const asked = server.requests.length;
  eq((await section('who').load(input([JAN]), signal)).state, 'none', 'own keys: without keys of its own, „who" stays away');
  eq((await section('mine').load(input([JAN]), signal)).state, 'none', 'own keys: and so does „my notes and connections"');
  eq((await traces([JAN])).lines.length, 0, 'own keys: no line in „last contact"');
  const lines = await X.personLines();
  ok(lines.lines.size === 0 && lines.words.size === 0, 'own keys: „Osoby" gets no lines');
  eq(await P.entryFor([JAN]), null, 'own keys: nothing is known');
  eq(server.requests.length, asked, 'own keys: and nothing was asked of the service');
  allowed = true;
}

/* == 2. Nothing is made on reading ========================================================================================= */
{
  eq(await X.notesLib(), null, 'first: no collection yet');
  eq((await section('who').load(input([JAN]), signal)).state, 'shown', 'first: the place stands anyway, ready to be written');
  ok(made === 0 && !server.libraries.some((r) => r.libraryId === NOTES), 'first: reading makes nothing');
}

/* == 3. Done when ============================================================================================================ */
const PHRASE = 'brother of the organist, wants to marry in June';
{
  await P.setLine([JAN], 'brother of the organist');
  await P.addNote([JAN], PHRASE, '2026-12-20');
  ok(made === 1 && server.libraries.some((r) => r.libraryId === NOTES && r.kind === 'notes'), 'write: the first write made the notes collection');
  const data = X.dataOf(X.notesLibNow());
  ok(data.kinds !== null, 'write: with the two kinds of the data file');
  eq(X.knownBack(data, 'brother'), null, 'word: „brother" is not known yet — the window asks for the way back');
  await P.connect([JAN], 'brother', key(ORGANIST), 'sister', { day: '2026-12-21' });
  eq(X.knownBack(X.dataOf(X.notesLibNow()), 'brother'), 'sister', 'word: from then on the pair is known');
  eq(X.knownBack(X.dataOf(X.notesLibNow()), 'Sister'), 'brother', 'word: both ways, case aside');

  const jan = await P.entryFor([JAN]);
  eq(jan.line, 'brother of the organist', 'his side: the one line');
  eq(jan.notes.map((n) => [n.day, n.text]), [['2026-12-20', PHRASE]], 'his side: the note');
  eq(jan.links.map((l) => [l.dir, l.word, l.other, l.day]), [['out', 'brother', key(ORGANIST), '2026-12-21']], 'his side: brother · the organist');
  const her = await P.entryFor([ORGANIST]);
  ok(her !== null && her.ids.length === 0, 'her side: no entry of her own — and still something is known');
  eq(her.links.map((l) => [l.dir, l.word, l.other, l.theirs]), [['in', 'sister', key(JAN), false]], 'her side: the way back, computed — sister · him');
  const stored = X.dataOf(X.notesLibNow()).people;
  eq(stored.length, 1, 'once: the connection is stored once, at the claimant');

  const june = await P.search('June');
  ok(june.some((f) => f.refs.some((r) => key(r) === key(JAN))), 'search: „June" finds him');
  ok((await P.search('sister')).some((f) => f.refs.some((r) => key(r) === key(ORGANIST))), 'search: the way back finds her');
  eq(await P.search('nothing-like-this'), [], 'search: what is not there finds nobody');

  const lines = await X.personLines();
  eq(lines.lines.get(key(JAN)), 'brother of the organist', '„Osoby": his row shows the line');
  ok((lines.words.get(key(JAN)) ?? '').includes('June') && (lines.words.get(key(ORGANIST)) ?? '').includes('sister'), '„Osoby": its own search finds both');

  const who = view('who', [JAN]);
  ok(who.includes('value="brother of the organist"'), 'window: „who" shows the line in its field');
  const mine = view('mine', [JAN]);
  ok(mine.includes(PHRASE) && mine.includes('brother') && mine.includes('data-notes-link="out"'), 'window: „mine" shows the note and the connection');
  const hers = view('mine', [ORGANIST]);
  ok(hers.includes('sister') && hers.includes('data-notes-link="in"') && hers.includes(X.t('cogitaNotes.links.wayBack')), 'window: her „mine" shows the way back');

  const t1 = await traces([JAN]);
  eq(t1.lines.map((l) => l.what), [X.t('cogitaNotes.trace', { text: PHRASE })], '„last contact": the note as a line');
  ok(t1.lines[0].open.startsWith('#/') && t1.lines[0].at instanceof Date, '„last contact": with a day and an address in the app');
  X.openPerson([JAN], { from: 'class' });
  eq((await traces([JAN])).lines.length, 0, 'others may see: no line in „last contact" while the window came from a class');
  ok(X.foldedAtFirst(section('who'), { from: 'class' }) && X.foldedAtFirst(section('mine'), { from: 'live' }), 'others may see: both places folded');
  ok(!X.foldedAtFirst(section('mine'), {}), 'others may see: open as usual otherwise');
  X.closeSheet();

  /* More connections: from another person (no way back asked: given), to a thing (never a way back), to a group. */
  await P.connect([PIOTR], 'friend', key(JAN), 'friend');
  await P.connect([JAN], 'sings at', TOWER, 'ignored', { label: 'Organ loft' });
  await P.connect([JAN], 'member of', `area:${GROUP}`);
  const jan2 = await P.entryFor([JAN]);
  eq(jan2.links.map((l) => [l.dir, l.word]), [['out', 'brother'], ['out', 'sings at'], ['out', 'member of'], ['in', 'friend']], 'connections: mine first, then the ones towards him');
  const thing = X.dataOf(X.notesLibNow()).people.find((e) => e.refs.includes(key(JAN))).links.find((l) => l.to === TOWER);
  ok(thing.back === undefined && thing.label === 'Organ loft', 'connections: a thing gets no way back, only what it was called');
  ok((await rejects(P.connect([JAN], 'self', key(JAN)))) !== null, 'connections: never with oneself');
  ok((await rejects(P.connect([JAN], ' ', key(ORGANIST)))) !== null, 'connections: never without a word');
}

/* == 4. Two entries of one person, notes from before, own fields ============================================================= */
{
  await P.setLine([CONTACT], 'neighbour from the third floor');
  await P.addNote([NEIGHBOUR], 'lent me a ladder', '2026-12-01');
  const both = await P.entryFor([NEIGHBOUR, CONTACT]);
  eq(both.ids.length, 2, 'two entries: joined later by People & Groups, shown together');
  eq([both.lines.length, both.notes.length], [1, 1], 'two entries: the line of one, the note of the other');
  ok(view('mine', [NEIGHBOUR, CONTACT]).includes('data-notes-merge'), 'two entries: the window offers to make them one');
  const dropped = both.ids[1];
  eq(await P.merge([NEIGHBOUR, CONTACT]), 2, 'two entries: made one');
  const one = await P.entryFor([NEIGHBOUR, CONTACT]);
  ok(one.ids.length === 1 && one.line === 'neighbour from the third floor' && one.notes.length === 1, 'two entries: nothing of either is lost');
  ok(!server.rows.get(NOTES).has(dropped) && ![...server.versions.keys()].some((k) => k.includes(dropped)), 'two entries: the other is forgotten with its versions');
  eq((await P.entryFor([CONTACT])).ids, one.ids, 'two entries: each entry finds the one');

  before.push({ ref: NEIGHBOUR, text: 'prefers mornings', at: '2026-11-02T10:00:00Z' }, { ref: NEIGHBOUR, text: 'changed meanwhile — refuse', at: '2026-11-03T10:00:00Z' });
  const taken = await P.takeOver([NEIGHBOUR], before.map((o) => ({ ...o })));
  eq(taken, { taken: 1, stayed: 1 }, 'from before: taken over; one whose old text changed meanwhile stays');
  eq(before.map((o) => o.text), ['changed meanwhile — refuse'], 'from before: the old text went only for what was taken');
  ok((await P.entryFor([NEIGHBOUR])).notes.some((n) => n.text === 'prefers mornings' && n.day === '2026-11-02'), 'from before: the note keeps its day');
  eq(await P.takeOver([NEIGHBOUR], before.map((o) => ({ ...o }))), { taken: 0, stayed: 1 }, 'from before: asked again, the one that stayed still stays');
  eq((await P.entryFor([NEIGHBOUR])).notes.filter((n) => n.text.startsWith('changed meanwhile')).length, 1, 'from before: and is not copied twice');

  const feast = await P.addField('person', 'Feast day', 'date');
  await P.setField([JAN], feast, '2026-06-24');
  eq((await P.entryFor([JAN])).extra[feast], '2026-06-24', 'own fields: a field of the owner on the person');
  const place = await P.addField('note', 'Place', 'line');
  const note = (await P.entryFor([JAN])).notes[0];
  await P.changeNote(note.id, { extra: { [place]: 'sacristy' } });
  eq((await P.entryFor([JAN])).notes[0].extra[place], 'sacristy', 'own fields: and on a note');
  ok((await P.search('sacristy')).some((f) => f.refs.some((r) => key(r) === key(JAN))), 'own fields: search finds them too');
  ok(feast !== place && /^[A-Za-z]/.test(feast), 'own fields: keys of their own');
}

/* == 5. Nowhere else ========================================================================================================= */
{
  const notesStore = X.notesLibNow().store;
  const base = withKeys(X.storeOf(ring, { libraryId: BASE, areaId: AREA }));
  await base.sync();
  const baseLib = new X.CogitaLibrary(base, true);
  await baseLib.saveKind(X.readKind(TOWER_KIND, { name: 'Tower', fields: [{ key: 'title', type: 'line', label: 'Title' }] }));
  await baseLib.saveEntity({ id: TOWER, kinds: [TOWER_KIND], data: { title: 'Organ loft' } });

  ok(!X.loadedStores().includes(notesStore) && X.loadedStores().includes(base), 'lists: my notes are not in loadedStores(), the base is');
  ok(!(await X.loadLibraries()).libraries.some((r) => r.libraryId === NOTES), 'lists: nor in the list of libraries');
  const hits = X.libraryHits();
  eq(holds(hits), [], 'Ctrl K: the open libraries hold none of it');
  ok(!hits.some((h) => h.id.includes(NOTES)), 'Ctrl K: nor the collection itself');
  ok(X.searchSources().every((s) => !/note/i.test(s.id)), 'Ctrl K: my notes are no source');
  eq(holds(await X.askSources('June', 300)), [], 'Ctrl K: the sources find none of it');
  const snap = X.snapshotDoc([{ store: base, kind: 'knowledge', name: 'Base' }, { store: notesStore, kind: 'knowledge', name: 'x' }], BASE, '2026-12-25T00:00:00Z');
  eq(holds(snap), [], 'snapshot: the base\'s copy holds none of it, even with my notes beside it');
  ok((await rejects(Promise.resolve().then(() => X.snapshotDoc([{ store: notesStore, kind: 'knowledge', name: 'x' }], NOTES, '2026-12-25T00:00:00Z')))) !== null, 'snapshot: my notes have none');
  eq(holds(X.exportCourse(baseLib, 'Base')), [], 'export: a base\'s export holds none of it');
  eq(holds(X.worldInputOf(baseLib, [])), [], 'map: the world map\'s input holds none of it');
  const at = X.pointsAt([TOWER]);
  ok(at.hits.length === 0 && X.textsAbout([TOWER]).texts.length === 0, 'points here: a tower my notes lead to shows nothing of them');
  eq(holds(server.bodies), [], 'service: no request carried any of it (sealed)');
  ok([...server.rows.get(NOTES).values()].every((r) => r.kind === 'note'), 'service: every row of my notes says only „note"');

  /* No module but the person window (`people/sectionsAll.ts`) reaches into the folder; the store opens it only here. */
  const files = [];
  const walk = async (dir) => { for (const d of await readdir(dir, { withFileTypes: true })) { const p = join(dir, d.name); if (d.isDirectory()) await walk(p); else if (/\.(tsx?|mjs)$/.test(d.name)) files.push(p); } };
  await walk(join(src, 'app'));
  const rel = (p) => p.replace(/\\/g, '/').slice(app.length);
  const reaching = [], opening = [];
  for (const f of files) {
    const r = rel(f);
    if (r.startsWith('cogita/notes/')) continue;
    const text = await readFile(f, 'utf8');
    const specs = [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)'(\.[^']*)'/g)].map((m) => posix.normalize(posix.join(posix.dirname(r), m[1])));
    if (specs.some((s) => s === 'cogita/notes' || s.startsWith('cogita/notes/'))) reaching.push(r);
    if (/import\s*\{[^}]*\bopenNotes\b[^}]*\}\s*from\s*'[^']*libraryStore'/.test(text)) opening.push(r);
  }
  const allowedReach = ['people/sectionsAll.ts'];
  eq(reaching.filter((r) => !allowedReach.includes(r)), [], 'imports: only the person window loads what I know about people');
  eq(opening.filter((r) => !r.startsWith('library/') && r !== 'aiAccess/aiSnapshot.ts'), [], 'imports: only the store, the snapshot (to refuse it) and cogita/notes open my notes');
}

/* == 6. Forget what I know about a person ==================================================================================== */
{
  const janIds = (await P.entryFor([JAN])).ids;
  const noteIds = (await P.entryFor([JAN])).notes.map((n) => n.id);
  const asked = server.requests.length;
  await P.forget([JAN]);
  eq(await P.entryFor([JAN]), null, 'forget: nothing is known about him any more');
  eq(await P.entryFor([ORGANIST]), null, 'forget: and the way back towards her went with it');
  eq((await P.entryFor([PIOTR])).links.length, 0, 'forget: a connection someone else had towards him is taken out');
  ok([...janIds, ...noteIds].every((x) => !server.rows.get(NOTES).has(x) && ![...server.versions.keys()].some((k) => k.includes(x))), 'forget: his entry and his notes left the service with every version');
  eq(X.knownBack(X.dataOf(X.notesLibNow()), 'brother'), null, 'forget: a word pair only he used is forgotten too');
  ok(server.requests.slice(asked).every((r) => !r.includes('/library/') || r.includes(NOTES)), 'forget: only my notes were touched');
  ok((await P.entryFor([NEIGHBOUR])) !== null, 'forget: everyone else stays');
  eq((await P.search('June')).length, 0, 'forget: „June" finds nobody now');
}

/* == 7. The data file ======================================================================================================== */
{
  const dicts = {};
  for (const lang of ['en', 'de', 'pl']) dicts[lang] = JSON.parse(await readFile(join(src, `locales/${lang}/cogitaNotes.json`), 'utf8'));
  const at = (dict, k) => k.split('.').slice(1).reduce((o, p) => (o === undefined ? undefined : o[p]), dict);
  const labels = X.STARTING_KINDS.flatMap((k) => [k.name, ...k.fields.map((f) => f.label)]);
  ok(labels.length === 9 && labels.every((k) => ['en', 'de', 'pl'].every((lang) => typeof at(dicts[lang], k) === 'string')), 'data file: every label of the starting kinds in all three languages');
  X.forgetLibraries();
  eq(X.notesLibNow(), null, 'sign out: my notes are let go with the libraries');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-notes-content-check: ${checks} checks passed`);
process.exit(0);
