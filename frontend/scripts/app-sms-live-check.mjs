/**
 * 2026-12-26 — PHONE AND BROWSER IN STEP (phone/live.ts, phone/smsArchive.ts), without a phone and without a service.
 *
 *   1. When to ask: a browser with somebody at it every 5 s, an idle one rarely; the phone every 7 s only while somebody watches.
 *      The queue is fetched only when something waits, the archive only when the phone has something newer.
 *   2. The list of batches: known + new; when something was removed, everything again.
 *   3. Archiving: nothing new = no question at all; one message = its print and itself; a long conversation is not sent again and
 *      again; a service that does not know the new questions still gets everything, once.
 *   4. The open app on a phone (phone/phoneJobs.ts startPhone), minute by minute: how often it really asks, and that a message goes up at once.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-sms-live-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { readerPause, phonePause, mustFetch, archiveDue, pulseOf } from '${app}phone/live';
export { archivePhone, archiveIndex, loadConversation, mergeBatches } from '${app}phone/smsArchive';
export { pendingOf } from '${app}phone/outbox';
`);
const out = join(workspace, 'bundle.mjs');
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' },
  plugins: [{
    name: 'service', setup(b) {
      b.onLoad({ filter: /[\\/]core[\\/]session\.ts$/ }, async (a) => {
        const text = await (await import('node:fs/promises')).readFile(a.path, 'utf8');
        return { contents: text.replace('export async function call<T>(', 'export const call = (path: string, init?: RequestInit): Promise<any> => (globalThis as any).__call(path, init);\nasync function realCall<T>('), loader: 'ts' };
      });
    }
  }]
});

/* The service, as Phone.Sms.cs and Phone.Live.cs answer. `old`: from before 2026-12-26. */
const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
const service = { batches: [], old: false, log: [], clock: Date.parse('2026-12-26T10:00:00Z') };
const refuse = (status) => { throw Object.assign(new Error('no'), { status }); };
globalThis.__call = async (path, init = {}) => {
  service.log.push(`${init.method ?? 'GET'} ${path.replace(/^.*?\/area/, '')}`);
  const url = new URL(path, 'http://x');
  const body = init.body === undefined ? null : JSON.parse(init.body);
  if (url.pathname.endsWith('/pulse')) return service.old ? refuse(404) : { archive: '1', outbox: '1', waiting: 0, watched: false };
  if (url.pathname.endsWith('/sms/known')) {
    if (service.old) refuse(404);
    const asked = Buffer.from(body.keys, 'base64url');
    const have = new Set(service.batches.flatMap((x) => x.prints));
    const found = [];
    for (let i = 0; i < asked.length; i += 16) { const k = asked.subarray(i, i + 16).toString('hex'); if (have.has(k)) found.push(k); }
    return { known: b64(Buffer.from(found.join(''), 'hex')) };
  }
  if (url.pathname.endsWith('/sms/batch')) {
    const raw = Buffer.from(body.keys, 'base64url');
    const prints = []; for (let i = 0; i < raw.length; i += 16) prints.push(raw.subarray(i, i + 16).toString('hex'));
    service.clock += 10_000;
    service.batches.push({ ...body, prints, createdAt: new Date(service.clock).toISOString() });
    return { stored: true };
  }
  if (init.method === 'DELETE') { service.batches = service.batches.filter((x) => !path.endsWith(x.batchId)); return { deleted: true }; }
  if (url.pathname.endsWith('/sms/batches')) { const ids = url.searchParams.get('ids').split(','); return { batches: service.batches.filter((x) => ids.includes(x.batchId)) }; }
  if (url.pathname.endsWith('/sms')) {
    const since = service.old ? null : url.searchParams.get('since');
    const some = since === null ? service.batches : service.batches.filter((x) => Date.parse(x.createdAt) > Date.parse(since) - 2000);
    return {
      batches: some.map((x) => ({ batchId: x.batchId, count: x.count, size: 1, createdAt: x.createdAt, epoch: x.epoch, summary: x.summary })),
      messages: service.batches.reduce((a, x) => a + x.count, 0), bytes: 1, limit: 100,
      ...(service.old ? {} : { total: service.batches.length, partial: since !== null }),
      keys: url.searchParams.get('keys') === 'false' ? '' : b64(Buffer.from(service.batches.flatMap((x) => x.prints).join(''), 'hex'))
    };
  }
  return refuse(500);
};
const m = await import(pathToFileURL(out).href);
const ok = (what) => console.log(`  ok  ${what}`);
const asked = () => { const l = service.log; service.log = []; return l; };

/* 1 */
const pulse = (o = {}) => ({ archive: 'a', outbox: 'o', waiting: 0, watched: false, ...o });
assert.equal(m.readerPause(pulse(), true), 5000);
assert.equal(m.readerPause(pulse(), false), 30_000);
assert.equal(m.readerPause(null, true), 30_000, 'no answer: not at full speed');
assert.equal(m.phonePause([pulse()]), 60_000);
assert.equal(m.phonePause([null, pulse({ watched: true })]), 7000);
assert.equal(m.phonePause(['absent']), 60_000);
assert.equal(m.mustFetch(pulse(), undefined), false);
assert.equal(m.mustFetch(pulse({ waiting: 1 }), 'n'), true);
assert.equal(m.mustFetch(pulse({ waiting: 1 }), 'o'), false, 'it waits for another phone: not fetched every seven seconds');
assert.equal(m.mustFetch('absent', undefined), true, 'an older service: look as before');
assert.equal(m.mustFetch(null, undefined), false);
const due = (o) => m.archiveDue({ newest: 5, archivedAt: 9, incomplete: false, triedAt: 0, now: 1e6, ...o });
assert.equal(due({}), false);
assert.equal(due({ newest: 10 }), true);
assert.equal(due({ newest: null }), false);
assert.equal(due({ archivedAt: null }), true);
assert.equal(due({ newest: 10, incomplete: true, triedAt: 1e6 - 60_000 }), false, 'what does not go in is not tried every minute');
assert.equal(due({ incomplete: true }), true);
service.old = true;
assert.equal(await m.pulseOf('area', 'reader'), 'absent');
service.old = false;
assert.equal((await m.pulseOf('area', 'reader')).archive, '1');
asked();
ok('when to ask');

/* 2 */
const ids = (...l) => l.map((batchId) => ({ batchId }));
assert.deepEqual(m.mergeBatches(ids('a', 'b'), ids('b', 'c'), 3), ids('a', 'b', 'c'));
assert.equal(m.mergeBatches(ids('a', 'b'), ids('c'), 2), null, 'something went: everything again');
ok('known and new batches');

/* 3 */
const key = crypto.getRandomValues(new Uint8Array(32));
const ctx = { who: {}, ring: {}, areaId: 'area', keys: new Map([[1, key]]), newest: { epoch: 1, key } };
const threads = new Map();
let next = 1, state = '', at = 0;
const put = (peer, body, date = Date.now()) => {
  if (!threads.has(peer)) threads.set(peer, []);
  threads.get(peer).push({ id: next++, kind: 'sms', box: 'in', address: peer, peers: [peer], body, subject: null, date, sentAt: date, parts: [], subId: 1, status: null });
};
const source = {
  threads: async () => ({ threads: [...threads].map(([threadId, l]) => ({ threadId, addresses: [threadId], date: l.at(-1).date })) }),
  exportMessages: async ({ threadId, afterSms, limit }) => {
    const l = threads.get(threadId).filter((x) => x.id > afterSms).slice(0, limit);
    return { messages: l, nextSms: l.at(-1)?.id ?? afterSms, nextMms: 0, done: l.length < limit };
  },
  archiveState: async () => ({ state }), setArchiveState: async (o) => { state = o.state; if (o.at) at = o.at; },
  lines: async () => ({ lines: [] })
};
const run = () => m.archivePhone(ctx, source, { media: false, choice: { mode: 'all', chosen: [] } });
const long = '+48600100200';
for (let i = 0; i < 1000; i++) put(long, `long ${i}`, 1000 + i);
for (let i = 0; i < 30; i++) put(`+486001003${String(10 + i)}`, 'hi', 5000 + i);
const before = Date.now();
assert.equal((await run()).added, 1030);
assert.ok(at >= before && at <= Date.now());
assert.equal(asked().filter((x) => x.includes('/known')).length, 0, 'many at once: all prints in one answer');
await run();
assert.deepEqual(asked(), [], 'nothing new: no question to the service');
put(long, 'one more');
assert.equal((await run()).added, 1);
assert.deepEqual(asked().map((x) => x.split(' ')[1].split('/').pop()), ['known', 'batch'], 'one message: its print, then itself');
ok('one new message costs two small questions');

await m.archiveIndex(ctx); asked();
const big = service.batches.filter((x) => x.count >= 200).map((x) => x.batchId);
for (let i = 0; i < 14; i++) { put(long, `short ${i}`, Date.now() + i); assert.equal((await run()).added, 1); }
assert.ok(big.every((id) => service.batches.some((x) => x.batchId === id)), 'big batches stay where they are');
const { conversations } = await m.archiveIndex(ctx);
const conv = conversations.find((c) => c.key.endsWith('600100200'));
const all = await m.loadConversation(ctx, conv);
assert.equal(all.length, 1015);
assert.equal(new Set(all.map((x) => x.key)).size, 1015);
assert.ok(conv.batches.length <= big.length + 8, `${conv.batches.length} batches`);
ok('small batches are put together, nothing is lost or doubled');

asked(); state = '';
const again = await run();
assert.deepEqual([again.added, again.known], [0, 1045]);
ok('a new installation sends nothing twice');

service.old = true; asked();
put(long, 'to an older service');
assert.equal((await run()).added, 1);
state = JSON.stringify({ ...JSON.parse(state), threads: { ...JSON.parse(state).threads, [long]: undefined } });
assert.equal((await run()).added, 0);
assert.equal((await m.archiveIndex(ctx)).summary.messages, 1046);
ok('an older service still works');

const entry = (stateNow, sendAt) => ({ id: 'x', state: stateNow, takenAt: 'x', closedAt: null, message: { conversation: 'c', body: 'yes', createdAt: 100_000, sendAt } });
const there = [{ box: 'out', body: 'yes', at: 100_500 }];
assert.equal(m.pendingOf([entry('taken', null)], 'c', there).length, 0);
assert.equal(m.pendingOf([entry('taken', null)], 'c', []).length, 1);
assert.equal(m.pendingOf([entry('taken', Date.now() + 1e6)], 'c', there).length, 1, 'planned for later: another one');
ok('an answer stands there once');

/* 4 — with a clock that is turned by hand */
const stubs = {
  'phone/here': "export const PHONE_PREF = 'p'; export const phoneHere = () => true;",
  'core/prefs': 'export const remembered = async (k, d) => d; export const setValue = () => {};',
  'core/session': 'export class WorkspaceError extends Error {} export const whoIsThere = async () => null; export const call = async (p) => globalThis.__w.ask(p);',
  'core/ahead': 'export const automatic = (n, run) => { void (async () => run())(); };',
  'core/platform': 'export const background = { onCheck: (f) => { globalThis.__w.check = f; return () => {}; } };',
  'phone/archiveSettings': "export const archiveSettings = async () => ({ areaId: 'a', areas: {}, mode: 'all', chosen: [] }); export const archiveArea = async () => ({ areaId: 'a', settings: {} });",
  'phone/phoneContext': "export const LOCKED = 'locked'; export const openArea = async () => ({}); export const openPhone = async () => ({});",
  'phone/smsArchive': 'export const archivePhone = async () => globalThis.__w.archive();',
  'phone/outbox': 'export const runOutbox = async () => globalThis.__w.outbox();',
  'phone/contactStore': 'export const toPhone = async () => ({});',
  'phone/phoneBook': "export const BOOK_PREF = 'b'; export const syncBook = async () => ({ added: 0, updated: 0 });",
  'phone/lines': 'export const forgetContacts = () => {};',
  'ui/dialogs': 'export const toast = () => {};',
  'lamps/timerStart': 'export const startLamps = async () => {};',
  'phone/native': 'export const Phone = globalThis.__w.phone; export const pluginSource = globalThis.__w.phone; export const bridgeSource = () => null;'
};
await writeFile(join(workspace, 'jobs.ts'), `export { startPhone } from '${app}phone/phoneJobs';`);
const jobs = join(workspace, 'jobs.mjs');
await build({
  entryPoints: [join(workspace, 'jobs.ts')], bundle: true, format: 'esm', platform: 'node', outfile: jobs, logLevel: 'error', define: { 'import.meta.env': '{}' },
  plugins: [{ name: 'stubs', setup(b) {
    b.onLoad({ filter: /src[\\/]app[\\/]/ }, (a) => {
      const name = a.path.replace(/\\/g, '/').replace(/^.*src\/app\//, '').replace(/\.tsx?$/, '');
      return stubs[name] === undefined ? undefined : { contents: stubs[name], loader: 'js' };
    });
  } }]
});
const { mock } = await import('node:test');
const w = globalThis.__w = {
  pulses: 0, archives: 0, outboxes: 0, answer: pulse(), newest: 100, archivedAt: 200, results: [],
  ask: () => { w.pulses++; return w.answer; },
  archive: () => { w.archives++; w.archivedAt = Date.now(); return { failed: 0, problem: null }; },
  outbox: () => { w.outboxes++; w.answer = { ...w.answer, waiting: 0, outbox: w.answer.outbox + '+' }; w.results = []; return {}; },
  phone: {
    status: async () => ({ smsRead: true, contacts: false, contactsSyncedAt: 1, archivedAt: w.archivedAt }),
    threads: async () => ({ threads: [{ date: w.newest }] }), scheduled: async () => ({ entries: w.results }),
    addListener: async (_, f) => { w.changed = f; }
  }
};
const listeners = [];
globalThis.document = { visibilityState: 'visible', addEventListener: (_, f) => listeners.push(f) };
globalThis.window = globalThis;
const jobsModule = await import(pathToFileURL(jobs).href);
mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 });
const pass = async (seconds) => { for (let i = 0; i < seconds * 2; i++) { mock.timers.tick(500); for (let k = 0; k < 12; k++) await new Promise(setImmediate); } };
const count = async (seconds) => { const b = { p: w.pulses, a: w.archives, o: w.outboxes }; await pass(seconds); return [w.pulses - b.p, w.archives - b.a, w.outboxes - b.o]; };
jobsModule.startPhone({ accountId: 'x' });
await pass(13);
assert.equal(w.pulses, 1);
assert.deepEqual(await count(600), [10, 0, 0], 'ten quiet minutes: one small question a minute, nothing else');
w.newest = Date.now(); w.changed();
assert.deepEqual((await count(3)).slice(1), [1, 0], 'a message: in the archive after two seconds');
w.newest = Date.now() + 1000;
assert.equal((await count(62))[1], 1, 'a message nobody told about: found within a minute');
w.answer = pulse({ watched: true }); await pass(60);
const lively = await count(70);
assert.ok(lively[0] >= 9 && lively[0] <= 10, `watched: every seven seconds (${lively[0]} in 70 s)`);
w.answer = { ...w.answer, waiting: 1, outbox: 'new' };
assert.equal((await count(8))[2], 1, 'an answer from the browser is fetched within seven seconds, once');
assert.equal((await count(30))[2], 0);
w.answer = pulse(); await pass(8);
w.answer = pulse({ waiting: 1, outbox: 'n2' }); w.check();
assert.equal((await count(1))[2], 1, 'woken by the service: at once');
document.visibilityState = 'hidden'; await pass(61);
assert.deepEqual(await count(600), [0, 0, 0], 'the app is not in front: nothing at all');
document.visibilityState = 'visible'; for (const f of listeners) f();
assert.equal((await count(1))[0], 1, 'back in front: looked at once');
mock.timers.reset();
ok('the open app asks as often as it should, and no more');

await rm(workspace, { recursive: true, force: true });
console.log('app-sms-live-check: all good');
process.exit(0); /* a timer of the bundled modules would keep it waiting */
