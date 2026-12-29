/**
 * 2026-12-29 — A VERY LARGE KNOWLEDGE BASE, on the side of the browser (documentation/COGITA.md, "Limits"; the service: `Api.Tests/BigSaveChecks.cs`).
 *
 *   A  the sync in pages: every page asked for, an entry that changed meanwhile once, an older service that knows no pages
 *   B  what a failed save says: refused, failed for sure, or nobody knows — never "nothing was saved" when that is not known
 *   C  the limits before an import: how many entries now, afterwards and at most; how many one file may write
 *
 *   node scripts/app-big-base-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { importFile, importWorld, towerEntry } from './fixtures/import-world.mjs';

const APP = join(dirname(fileURLToPath(import.meta.url)), '../src/app/').split(sep).join('/');
const work = await mkdtemp(join(tmpdir(), 'big-base-'));
let failed = 0, passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

await writeFile(join(work, 'entry.ts'), `
export { loadEntries, loadOpen, loadSeatEntries, putEntries, putEntry, putTogether } from '${APP}library/library';
export { saveImport } from '${APP}library/importSave';
export { memoryBase } from '${APP}cogita/memoryBase';
export { applyImport } from '${APP}cogita/json';
export { importSession } from '${APP}cogita/importReview';
export { roomAfter } from '${APP}cogita/importPage/importSteps';
export { SAVE_ALL_MAX } from '${APP}library/libraryStore';
export { WorkspaceError } from '${APP}core/session';
`);
await build({ entryPoints: [join(work, 'entry.ts')], outfile: join(work, 'bundle.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error', loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: 'http://api' }) } });
globalThis.BroadcastChannel = undefined;
const A = await import(pathToFileURL(join(work, 'bundle.mjs')).href);

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const asked = [];
const serve = (answer) => { asked.length = 0; globalThis.fetch = async (url, init = {}) => { asked.push(`${init.method ?? 'GET'} ${String(url).replace(/^.*?(?=\/(workspace|library|seat)\/)/, '')}`); return answer(new URL(String(url), 'http://api'), init, asked.length); }; };
const thrown = async (run) => { try { await run(); return null; } catch (e) { return e; } };

/* -- A: pages ---------------------------------------------------------------------------------------------------- */
const row = (id, version = 1) => ({ entryId: id, kind: 'question', epoch: 1, sealed: 'x', version, createdAt: 't', updatedAt: `t${version}`, deletedAt: null });
const pages = { '': { now: 'n1', next: '7_b', entries: [row('a'), row('b')] }, '7_b': { now: 'n2', next: '8_c', entries: [row('c')] }, '8_c': { now: 'n3', next: null, entries: [row('d'), row('a', 2)] } };
serve((url) => json(pages[url.searchParams.get('after') ?? '']));
const all = await A.loadEntries('L', null);
check('A every page is asked for, each after the one before', asked, ['GET /workspace/library/L/entries?light=1&paged=1', 'GET /workspace/library/L/entries?light=1&paged=1&after=7_b', 'GET /workspace/library/L/entries?light=1&paged=1&after=8_c']);
check('A the time of the first page; an entry changed meanwhile once, as it is now', [all.now, all.entries.map((e) => `${e.entryId}${e.version}`)], ['n1', ['b1', 'c1', 'd1', 'a2']]);
await A.loadEntries('L', '2026-12-01T00:00:00Z', undefined, ['flow']);
check('A with a time and kinds they go along on every page', asked.slice(3).every((x) => x.includes('since=') && x.includes('kinds=flow') && x.includes('paged=1')) && asked.length === 6);
serve(() => json({ now: 'n1', entries: [row('a')] }));
check('A an older service: one answer, one question', [(await A.loadEntries('L', null)).entries.length, asked.length], [1, 1]);
await A.loadEntries('L', null, ['a']);
check('A entries by their id come without pages', asked[1], 'GET /workspace/library/L/entries?ids=a');
serve((url) => json({ ...pages[url.searchParams.get('after') ?? ''], libraryId: 'L', areaId: 'A', nameSealed: 'N', nameEpoch: 1 }));
const open = await A.loadOpen('L', null);
check('A a public base too, with its name', [open.entries.length, open.nameSealed, asked.length], [4, 'N', 3]);
check('A a seat too', [(await A.loadSeatEntries('T', 'L', null)).entries.length, asked[3].startsWith('GET /seat/T/library/L/entries?')], [4, true]);
serve(() => json({ now: 'n', next: '7_b', entries: [] }));
check('A a service that goes round in circles is stopped', (await thrown(() => A.loadEntries('L', null))) !== null && asked.length < 5);
serve((url, init, n) => (n === 1 ? json(pages['']) : json({ error: 'x', traceId: 'T-1', code: 'dbTimeout', nothingSaved: false }, 500)));
check('A half of the pages is no answer', (await thrown(() => A.loadEntries('L', null)))?.message, 'The database took too long to answer. Report code: T-1');

/* -- B: what a failed save says ------------------------------------------------------------------------------------ */
const entries = [{ entryId: 'a', kind: 'question', epoch: 1, sealed: 'x', version: 0 }];
const save = async (answer, how = () => A.putEntries('L', entries)) => { serve(answer); const e = await thrown(how); return [e?.verdict ?? null, e?.message ?? '']; };
const fault = (body) => () => json({ error: 'Błąd usługi.', traceId: 'T-2', ...body }, 500);
const FULL = { error: 'po polsku', verdict: 'full', library: 'L', now: 49900, after: 200123, max: 200000 };
const UNSURE = ' It is not known whether this was saved: either all of it was, or none of it. Reload the page and look before you save it again.';
for (const [code, words] of Object.entries({ dbTimeout: 'The database took too long to answer.', dbBusy: 'The database is busy with another save. Please try again in a moment.', dbFull: 'There is no space left in the database. The administrator has to make room first.', dbUnreachable: 'The service cannot reach its database right now. Please try again in a few minutes.', memory: 'The service ran out of memory for this task.' }))
  check(`B ${code}: in words, with the code for the log`, await save(fault({ code, nothingSaved: true })), [null, `${words} Report code: T-2`]);
check('B a failure without a name, nothing saved', await save(fault({ code: null, nothingSaved: true })), [null, 'Service error. Please try again. Report code: T-2']);
check('B a word nobody knows (and none from the prototype) is a failure without a name', [(await save(fault({ code: 'toString', nothingSaved: true })))[1], (await save(fault({ code: 'new', nothingSaved: true })))[1]], Array(2).fill('Service error. Please try again. Report code: T-2'));
check('B the service does not know whether it was saved: neither do we', await save(fault({ code: 'dbTimeout', nothingSaved: false })), ['unsure', `The database took too long to answer. Report code: T-2${UNSURE}`]);
check('B an older service says nothing about it: the same', (await save(fault({})))[0], 'unsure');
check('B no answer at all: the same', await save(() => { throw new TypeError('offline'); }), ['unsure', `Could not connect to the service.${UNSURE}`]);
check('B the library is full: its numbers', await save(() => json(FULL, 400)), ['full', 'Nothing was saved: this library holds 49,900 entries and would hold 200,123 after this save. The limit is 200,000.']);
check('B … also for one entry and for several libraries', [(await save(() => json(FULL, 400), () => A.putEntry('L', 'a', {})))[0], (await save(() => json(FULL, 400), () => A.putTogether([{ libraryId: 'L', entries, remove: [] }])))[0]], ['full', 'full']);
check('B a newer version somewhere stays what it was', await save(() => json({ error: 'Nic nie zapisano: 1', verdict: 'stale', problems: [] }, 409)), ['stale', 'Nic nie zapisano: 1']);
const many = Array.from({ length: 2500 }, (_, i) => ({ ...entries[0], entryId: `e${i}` }));
const staged = await save((url, init, n) => { if (n === 2) throw new TypeError('offline'); return json({ token: 'tok' }); }, () => A.putEntries('L', many));
check('B the connection breaks between two pieces: nothing was saved yet, so nobody is unsure', staged, [null, 'Could not connect to the service.']);
const last = await save((url) => { if (url.pathname.endsWith('/stage')) return json({ token: 'tok' }); throw new TypeError('offline'); }, () => A.putEntries('L', many));
check('B it breaks at the last call: unsure', [last[0], asked.length], ['unsure', 3]);

const { writer: lib } = await A.memoryBase(importWorld(3), { libraryId: 'big', areaId: 'area' });
const session = A.importSession(lib, importFile({ entities: [towerEntry(9)] }));
const plan = session.decide({ accepted: new Set(session.changes().map((c) => c.id)), edited: new Map() }).plan;
const failing = (e) => { lib.saveBatch = () => Promise.reject(e); return thrown(() => A.applyImport(lib, plan, () => undefined)); };
check('B an import: a failure for sure', (await failing(new A.WorkspaceError('The database took too long to answer.')))?.message, 'Nothing was saved: The database took too long to answer.');
check('B an import: full, said once', (await failing(new A.WorkspaceError('Nothing was saved: full.', 'full')))?.message, 'Nothing was saved: full.');
check('B an import: nobody knows, so nobody says "nothing was saved"', (await failing(new A.WorkspaceError('Lost.', 'unsure')))?.message, 'Lost.');
let single = 0;
const store = (verdict) => ({ saveAll: () => Promise.reject(new A.WorkspaceError('no', verdict)), saveMany: async () => { single += 1; return { saved: [], failed: [] }; } });
const tried = [];
for (const v of ['full', 'unsure', 'stale']) { const e = await thrown(() => A.saveImport(store(v), [], () => undefined, () => '')); tried.push([v, e?.verdict ?? null, single]); }
check('B the Library: no room, or nobody knows: not one after the other', tried, [['full', 'full', 0], ['unsure', 'unsure', 0], ['stale', null, 1]]);

/* -- C: the limits before the import -------------------------------------------------------------------------------- */
const of = (added, changed, removed) => ({ kinds: [], entities: Array.from({ length: added + changed }, (_, i) => ({ isNew: i < added })), docs: [{ isNew: true }], removals: Array(removed).fill({}) });
const room = (now, max = 100) => ({ entries: now, max, maxItems: 20 });
check('C now, afterwards, at most; what the file writes', A.roomAfter(of(5, 3, 2), room(90), 20), { now: 90, after: 94, max: 100, items: 11, most: 20, over: null });
check('C exactly full fits, one more does not', [A.roomAfter(of(9, 0, 0), room(90), 20).over, A.roomAfter(of(10, 0, 0), room(90), 20).over], [null, 'entries']);
check('C a base over its limit may still be changed and tidied', [A.roomAfter(of(1, 5, 2), room(150), 20).over, A.roomAfter(of(2, 5, 2), room(150), 20).over], [null, 'entries']);
check('C too many items for one file', [A.roomAfter(of(1, 18, 0), room(1), 99).over, A.roomAfter(of(1, 19, 0), room(1), 99).over], [null, 'items']);
check('C a service that does not say it: the items alone', A.roomAfter(of(1, 20000, 0), null, A.SAVE_ALL_MAX), { now: null, after: null, max: null, items: 20002, most: 20000, over: 'items' });

await rm(work, { recursive: true, force: true });
console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
