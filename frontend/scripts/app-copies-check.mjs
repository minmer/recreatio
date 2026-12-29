/**
 * 2026-12-20 — FLUENT AND WITHOUT A NETWORK: what this device keeps, what is fetched ahead, what a kept world is (documentation/OFFLINE.md).
 * Against a service in the memory; a „device" is a store (localStorage + IndexedDB), a „tab" an instance of the modules on it.
 *
 *   1. `core/ahead.ts`       the order (next, soon, idle), how many at once, once per key, taking back, a failure waits, no network /
 *                            data saver / hidden page, computing one at a time, a hanging task, another account
 *   2. `core/copies.ts`      which answers are kept; sealed; the copy first and then the service; never after one's own change; without
 *                            a network; „no longer yours"; another account, the strict mode; tidying, clearing, signing out
 *   3. `core/session.ts`     the same question twice goes out once; a new tab finds the key without waiting for other tabs
 *   4. `core/keptFiles.ts`   files, pins, tidying
 *   5. `cogita/worldOffline` which files belong to a world
 *   6. `cogita/learnerCopy`  the progress: the copy first, only the news from the service, without a network too
 *   7. `core/loading.ts`, `core/reach.ts`, `core/afterPaint.ts`, the days the calendar opens with
 *
 *   node scripts/app-copies-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-copies-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
const API = 'http://copies.test';

/* -- A device: localStorage and IndexedDB, shared by its tabs ------------------------------------------------------------------- */
let disk = null;
const newDevice = () => ({ local: new Map(), idb: new Map() });
const use = (device) => { disk = device; globalThis.__idb = device.idb; };
globalThis.localStorage = {
  getItem: (k) => disk.local.get(k) ?? null, setItem: (k, v) => { disk.local.set(k, String(v)); }, removeItem: (k) => { disk.local.delete(k); },
  key: (i) => [...disk.local.keys()][i] ?? null, get length() { return disk.local.size; }, clear: () => disk.local.clear()
};
globalThis.BroadcastChannel = undefined;

const stub = join(workspace, 'idb.ts').replace(/\\/g, '/');
await writeFile(stub, `
export const STORES = ['library', 'outbox', 'progress', 'offline'] as const;
export const COPY_STORES = ['copies', 'copyIndex', 'files'] as const;
const disk = (): Map<string, unknown> => (globalThis as unknown as { __idb: Map<string, unknown> }).__idb;
const at = (s: string, key: string) => s + '|' + key;
export const idbGet = async <T>(s: string, key: string): Promise<T | null> => (disk().has(at(s, key)) ? structuredClone(disk().get(at(s, key))) as T : null);
export async function idbPut(s: string, key: string, value: unknown): Promise<boolean> { disk().set(at(s, key), structuredClone(value)); return true; }
export async function idbUpdate(s: string, key: string, change: (had: unknown) => unknown): Promise<boolean> { const had = disk().get(at(s, key)); const value = change(had === undefined ? null : structuredClone(had)); if (value === undefined) disk().delete(at(s, key)); else disk().set(at(s, key), structuredClone(value)); return true; }
export async function idbDelete(s: string, key: string): Promise<void> { disk().delete(at(s, key)); }
export async function idbKeys(s: string, prefix = ''): Promise<string[]> { return [...disk().keys()].filter((k) => k.startsWith(at(s, prefix))).map((k) => k.slice(s.length + 1)); }
export async function idbClear(s: string): Promise<void> { for (const k of [...disk().keys()]) if (k.startsWith(s + '|')) disk().delete(k); }
export async function idbForget(...all: readonly string[]): Promise<void> { for (const s of all) await idbClear(s); }
`);
const entry = join(workspace, 'entry.ts');
await writeFile(entry, `
export { createAhead } from '${app}core/ahead';
export * from '${app}core/copies';
export { keepFile, keptFile, pinFile, unpinFiles, dropFile, tidyFiles, FILE_MAX } from '${app}core/keptFiles';
export { call, signInWithKey, heldKeyFor, askKeptAhead, knowWho, Unreachable, WorkspaceError } from '${app}core/session';
export { aad, Field, seal, toBase64Url, newWrapPair } from '${app}core/crypto';
export { reachable, onReach } from '${app}core/reach';
export { afterPaint } from '${app}core/afterPaint';
export * as loading from '${app}core/loading';
export { worldFiles } from '${app}cogita/worldOffline';
export { Learner } from '${app}cogita/learn';
export { stale, askSince } from '${app}cogita/learnerCopy';
export { openingRange } from '${app}calendar/calendarModel';
export { likelyNext, chatTasks } from '${app}chat/chatAhead';
export * as lanes from '${app}core/lanes';
export { ahead, automatic, aheadState, resetAhead } from '${app}core/ahead';
export { readPreload, preloads, preloadMode, setPreloadMode } from '${app}core/preload';
export { keptRoom, roomOfRow, withNewest } from '${app}chat/chat';
export { startEarlier, earlierFrom, takeEarlier } from '${app}chat/earlier';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) },
  loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error',
  plugins: [{ name: 'idb-stub', setup(b) { b.onResolve({ filter: /[\\/]idb$/ }, () => ({ path: stub })); } }]
});
let tabs = 0;
const newTab = () => import(`${pathToFileURL(join(workspace, 'entry.mjs')).href}?tab=${tabs += 1}`);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
/** Until everything that was set off has settled. */
/* Until everything set going is done: sealing and opening run beside this thread, so their end is counted, not guessed. */
let sealing = 0;
for (const name of ['encrypt', 'decrypt', 'importKey', 'exportKey', 'deriveBits', 'deriveKey', 'digest', 'sign', 'verify', 'generateKey']) {
  const real = crypto.subtle[name].bind(crypto.subtle);
  Object.defineProperty(crypto.subtle, name, { configurable: true, value: async (...all) => { sealing += 1; try { return await real(...all); } finally { sealing -= 1; } } });
}
const rest = async () => { for (let quiet = 0; quiet < 30;) { await new Promise((r) => setImmediate(r)); quiet = sealing === 0 ? quiet + 1 : 0; } };

/* -- The service ---------------------------------------------------------------------------------------------------------------- */
const service = {
  off: false, answers: new Map(), status: new Map(), log: [], hulls: new Map(), hold: null, batches: [], clock: Date.now() - 3_600_000,
  asked(path) { return this.log.filter((l) => l === `GET ${path}`).length; }
};
const accounts = new Map();
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  if (url.origin !== API) throw new Error(`refused: ${url.href}`);
  const method = init.method ?? 'GET';
  const path = url.pathname + url.search;
  service.log.push(`${method} ${path}`);
  if (service.off) throw new TypeError('offline');
  if (service.hold !== null && method === 'GET') await service.hold;
  if (path === '/auth/login') return json(accounts.get(JSON.parse(init.body).loginId));
  if (url.pathname === '/workspace/key') {
    if (method === 'POST') { const b = JSON.parse(init.body); service.hulls.set(b.deviceId, b.sealed); return json({ ok: true }); }
    const sealed = service.hulls.get(url.searchParams.get('device'));
    return sealed === undefined ? json({ error: 'none' }, 404) : json({ sealed });
  }
  if (url.pathname === '/workspace/learn/batches') {
    if (method === 'POST') {
      const { batches } = JSON.parse(init.body);
      for (const b of batches) if (!service.batches.some((x) => x.batchId === b.batchId)) service.batches.push({ ...b, key: b.keyForHolder, createdAt: new Date(service.clock += 1000).toISOString() });
      return json({ stored: batches.map((b) => b.batchId) });
    }
    const since = url.searchParams.get('since');
    return json({ now: new Date(service.clock += 1000).toISOString(), forArea: false, more: false, next: null,
      batches: service.batches.filter((b) => b.libraryId === url.searchParams.get('libraryId') && (since === null || b.createdAt >= since)) });
  }
  if (method !== 'GET') return json({ ok: true });
  if (service.status.has(path)) return json({ error: 'no' }, service.status.get(path));
  return service.answers.has(path) ? json(service.answers.get(path)) : json({ error: 'none' }, 404);
};

try {
  const D = newDevice();
  use(D);
  const M = await newTab();

  /* ══ 1. The next thing, ahead ══════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const world = { online: true, thrifty: false, hidden: false, now: 1000, local: false };
    const env = { quiet: (run) => queueMicrotask(run), idle: (run) => queueMicrotask(run), online: () => world.online, local: false, thrifty: () => world.thrifty, hidden: () => world.hidden, now: () => world.now };
    /* Every task waits for its own sign. */
    const make = (over = {}) => {
      const a = M.createAhead({ ...env, ...over });
      const begun = [];
      const ends = new Map();
      const task = (key, when = 'next', kind = 'data') => ({ key, kind, when, run: () => { begun.push(key); return new Promise((ok, no) => ends.set(key, { ok, no })); } });
      const end = async (key, ok = true) => { ends.get(key)[ok ? 'ok' : 'no'](new Error('x')); await rest(); };
      return { a, begun, task, end };
    };
    {
      const { a, begun, task, end } = make();
      a.offer([task('i1', 'idle'), task('i2', 'idle'), task('s1', 'soon'), task('s2', 'soon'), task('s3', 'soon'), task('n1'), task('n2'), task('n3'), task('n4')]);
      check('1 nothing begins at once: first the picture', begun, []);
      await rest();
      check('1 the very next things first, three at once', begun, ['n1', 'n2', 'n3']);
      await end('n1');
      check('1 a place is free: the fourth', begun.slice(3), ['n4']);
      await end('n2'); await end('n3');
      check('1 then the steps after it, two at once (one `next` still runs)', begun.slice(4), ['s1']);
      await end('n4');
      check('1 …', begun.slice(5), ['s2']);
      await end('s1'); await end('s2');
      check('1 what may be needed later only alone', begun.slice(6), ['s3']);
      await end('s3'); await end('i1'); await end('i2');
      check('1 everything ran once, in this order', [begun, a.state()], [['n1', 'n2', 'n3', 'n4', 's1', 's2', 's3', 'i1', 'i2'], { waiting: [], running: [], done: 9 }]);
      a.offer([task('n1'), task('i1', 'idle')]);
      await rest();
      check('1 a key that is done is not fetched again', begun.length, 9);
    }
    {
      const { a, begun, task, end } = make();
      const back1 = a.offer([task('a'), task('b'), task('c'), task('d'), task('e', 'idle')]);
      const back2 = a.offer([task('d', 'soon'), task('e', 'next')]);
      await rest();
      check('1 the same key from two views waits once; wanted sooner it moves up', a.state().waiting, ['d', 'e']);
      back1(); back1();
      check('1 a view that goes takes back what has not begun — unless another view wants it too', a.state().waiting, ['d', 'e']);
      back2();
      check('1 … and what nobody wants any more is gone', a.state().waiting, []);
      for (const k of ['a', 'b', 'c']) await end(k);
      check('1 what had begun runs to its end', [begun, a.state().done], [['a', 'b', 'c'], 3]);
    }
    {
      const { a, begun, task, end } = make();
      a.offer([task('x')]); await rest(); await end('x', false);
      a.offer([task('x')]); await rest();
      check('1 a failure is silent, and offered again at once it does not run', begun, ['x']);
      world.now += 20_001;
      a.offer([task('x')]); await rest(); await end('x', false);
      world.now += 20_001;
      a.offer([task('x')]); await rest();
      check('1 after 20 s once more, the second time the wait is longer', begun, ['x', 'x']);
      world.now += 20_001;
      a.offer([task('x')]); await rest(); await end('x');
      check('1 … and then it is done', [begun.length, a.state().done], [3, 1]);
      a.offer([{ key: 'throws', kind: 'data', when: 'next', run: () => { throw new Error('at once'); } }]); await rest();
      check('1 a task that throws at once harms nobody', a.state().running, []);
    }
    {
      const { a, begun, task, end } = make();
      world.online = false;
      a.offer([task('data'), task('code', 'next', 'code'), task('media', 'next', 'media')]); await rest();
      check('1 no network: only files are tried (they may lie on this device)', begun, ['media']);
      world.online = true; a.wake(); await rest();
      check('1 the network is back: the rest goes on', begun, ['media', 'data', 'code']);
      for (const k of begun.slice()) await end(k);
      world.thrifty = true;
      a.offer([task('m-next', 'next', 'media'), task('m-soon', 'soon', 'media'), task('d-soon', 'soon')]); await rest();
      check('1 a data saver: of the files only the very next one', begun.slice(3), ['m-next', 'd-soon']);
      world.thrifty = false;
      for (const k of ['m-next', 'd-soon']) await end(k);
      a.wake(); await rest(); await end('m-soon');
      world.hidden = true;
      a.offer([task('idle', 'idle'), task('hid-next')]); await rest();
      check('1 a hidden page fetches nothing for later', begun.slice(6), ['hid-next']);
      await end('hid-next');
      world.hidden = false; a.wake(); await rest();
      check('1 … and goes on when it is seen again', begun.at(-1), 'idle');
      const app1 = make({ local: true });
      world.online = false;
      app1.a.offer([app1.task('code', 'next', 'code')]); await rest();
      check('1 in the app the program lies on the device: its parts load without a network', app1.begun, ['code']);
      world.online = true;
    }
    {
      const { a, begun, task, end } = make();
      a.offer([task('w1', 'idle', 'work'), task('w2', 'idle', 'work'), task('n1'), task('n2'), task('n3')]); await rest();
      check('1 computing: one at a time, and it takes no place from the fetching', [...begun].sort(), ['n1', 'n2', 'n3', 'w1']);
      await end('w1');
      check('1 …', begun.at(-1), 'w2');
      a.reset();
      a.offer([task('n1')]); await rest();
      check('1 another account: nothing is remembered', [begun.at(-1), a.state().done], ['n1', 0]);
      const again = begun.length;
      await end('w2');
      check('1 … and the end of an old task counts for nobody', [begun.length, a.state().done], [again, 0]);
    }
    {
      mock.timers.enable({ apis: ['setTimeout'] });
      const { a, begun, task } = make();
      a.offer([task('h1'), task('h2'), task('h3'), task('after')]); await rest();
      mock.timers.tick(30_001); await rest();
      check('1 a task that hangs gives its place back after half a minute', begun, ['h1', 'h2', 'h3', 'after']);
      mock.timers.reset();
    }
  }

  /* ══ 2. The copies of the answers ══════════════════════════════════════════════════════════════════════════════════════════════ */
  const account = async (n, keyKeeping = 'kept') => {
    const accountId = `0000000${n}-0000-4000-8000-00000000000${n}`;
    const key = new Uint8Array(32).fill(n);
    const master = new Uint8Array(32).fill(100 + n);
    const who = { accountId, loginId: `user${n}`, keyKeeping, masterKeySealed: M.toBase64Url(await M.seal(key, M.aad('kernel', 'account', accountId, M.Field.AccountMasterKey, 1), master)) };
    accounts.set(who.loginId, who);
    return { who, key };
  };
  const anna = await account(1);
  const ben = await account(2);
  const CHAT = '/workspace/chat/aaaaaaaa-0000-4000-8000-000000000001';
  const CHAT2 = '/workspace/chat/aaaaaaaa-0000-4000-8000-000000000002';
  const AREA = 'bbbbbbbb-0000-4000-8000-000000000001';
  {
    const day = encodeURIComponent('2026-12-13T23:00:00.000Z');
    const second = encodeURIComponent('2026-12-20T10:17:43.512Z');
    check('2 kept: what the app opens with', ['/workspace/chats', '/workspace/areas', '/workspace/modules', '/workspace/roles', `/workspace/area/${AREA}/keys`, `${CHAT}/messages`, CHAT,
      `/workspace/agenda?from=${day}&to=${day}`, `/workspace/tasks?from=${day}&to=${day}`].map(M.isKept), Array(9).fill(true));
    check('2 never kept: what is asked for once, what is edited as a whole, the sign-in', [`/workspace/agenda?from=${second}&to=${day}`, `/workspace/module/${AREA}`, `${CHAT}/messages?before=x`, '/auth/me', `/workspace/key?device=x`, '/workspace/chats/search'].map(M.isKept), Array(6).fill(false));

    service.answers.set('/workspace/areas', { areas: ['early'] });
    await M.call('/workspace/areas');
    await M.signInWithKey('user1', anna.key);
    check('2 the copies open with the account’s key', await M.openCopies(anna.who), true);
    await rest();
    check('2 an answer that came before the key is kept too', await M.callFrom('kept', '/workspace/areas'), { areas: ['early'] });

    service.answers.set('/workspace/chats', { chats: ['Geheimer Name'] });
    await M.call('/workspace/chats'); await rest();
    const bytes = [...D.idb].map(([k, v]) => k + (v.sealed instanceof Uint8Array ? Buffer.from(v.sealed).toString('latin1') : JSON.stringify(v))).join('\n');
    check('2 nothing readable lies on the device', [bytes.includes('Geheimer'), bytes.includes('early'), D.idb.has(`copies|${anna.who.accountId}:/workspace/chats`)], [false, false, true]);

    const seen = [];
    service.answers.set('/workspace/chats', { chats: ['new'] });
    service.hold = new Promise((r) => setTimeout(r, 60));
    const value = await M.keptFirst((from) => M.callFrom(from, '/workspace/chats'), (v, from) => seen.push([from, v.chats[0]]));
    service.hold = null;
    check('2 first the copy, then the service', [seen, value.chats], [[['kept', 'Geheimer Name'], ['service', 'new']], ['new']]);
    await rest();
    check('2 while the service answers, its word counts', (await M.call('/workspace/chats')).chats, ['new']);
    const late = [];
    await M.keptFirst((from) => (from === 'kept' ? new Promise((r) => setTimeout(() => r('old'), 20)) : Promise.resolve('now')), (v) => late.push(v));
    await new Promise((r) => setTimeout(r, 40));
    check('2 a late copy never replaces the answer of the service', late, ['now']);

    for (const p of [`${CHAT}/messages`, `${CHAT2}/messages`]) { service.answers.set(p, { messages: [p] }); await M.call(p); }
    await rest();
    const early = (path) => M.callFrom('kept', path).then(() => 'copy', (e) => (e instanceof M.NotKept ? 'wait' : 'error'));
    await new Promise((r) => setTimeout(r, 5));
    await M.call(`${CHAT}/read`, { method: 'POST', body: '{}' });
    check('2 „read" changes nothing that is shown early', await early(`${CHAT}/messages`), 'copy');
    await M.call(`${CHAT}/messages`, { method: 'POST', body: '{}' });
    check('2 after an own message its conversation waits for the service — the others do not', [await early(`${CHAT}/messages`), await early(`${CHAT2}/messages`), await early('/workspace/chats')], ['wait', 'copy', 'copy']);
    await M.call('/workspace/areas', { method: 'POST', body: '{}' });
    check('2 after any other change everything waits', [await early(`${CHAT2}/messages`), await early('/workspace/areas')], ['wait', 'wait']);
    await new Promise((r) => setTimeout(r, 5));
    await M.call('/workspace/areas'); await rest();
    check('2 … until the service said it anew (also when it says the same)', await early('/workspace/areas'), 'copy');

    service.off = true;
    check('2 no network: the question itself is answered from the copy (also after a change)', [(await M.call(`${CHAT2}/messages`)).messages, M.wasCopy(`${CHAT2}/messages`), M.reachable()], [[`${CHAT2}/messages`], true, false]);
    check('2 … without a copy it fails as before', await M.call('/workspace/modules').then(() => 'answer', (e) => e instanceof M.Unreachable), true);
    check('2 … a write fails and is never taken for done', await M.call('/workspace/areas', { method: 'POST', body: '{}' }).then(() => 'answer', (e) => e instanceof M.Unreachable), true);
    service.off = false;
    await M.call(`${CHAT2}/messages`);
    check('2 the network is back: no longer a copy', [M.wasCopy(`${CHAT2}/messages`), M.reachable()], [false, true]);

    service.status.set(`${CHAT2}/messages`, 403);
    await M.call(`${CHAT2}/messages`).catch(() => undefined); await rest();
    check('2 „no longer for you": the copy is gone', D.idb.has(`copies|${anna.who.accountId}:${CHAT2}/messages`), false);
    service.status.clear();

    await M.keepText('learner:x', 'own text');
    check('2 a text of the device itself', [await M.keptText('learner:x'), await M.keptText('learner:y')], ['own text', null]);
  }

  /* ══ 3. The one way to the service, a new tab ══════════════════════════════════════════════════════════════════════════════════ */
  {
    const before = service.asked('/workspace/areas');
    const both = await Promise.all([M.call('/workspace/areas'), M.call('/workspace/areas')]);
    check('3 the same question at the same moment goes out once; each gets its own answer', [service.asked('/workspace/areas') - before, both[0] !== both[1]], [1, true]);
    let free; service.hold = new Promise((r) => { free = r; });
    const was = service.asked('/workspace/areas');
    const first = M.call('/workspace/areas'); await rest();
    const write = M.call('/workspace/areas', { method: 'POST', body: '{}' }); await rest();
    const second = M.call('/workspace/areas'); await rest();
    free(); service.hold = null; await Promise.all([first, write, second]);
    check('3 … but never across a change: the question after it goes out itself', service.asked('/workspace/areas') - was, 2);

    const T = await newTab();
    const asked = service.log.filter((l) => l.startsWith('GET /workspace/key')).length;
    const [k1, k2] = await Promise.all([T.heldKeyFor(anna.who), T.heldKeyFor(anna.who)]);
    check('3 a new tab: the kept key, asked for once by however many', [Buffer.from(k1.key).equals(Buffer.from(anna.key)) && k1.way === 'first', k1 === k2, service.log.filter((l) => l.startsWith('GET /workspace/key')).length - asked], [true, true, 1]);
    check('3 … and the copies open for it without another question', [await T.openCopies(anna.who), (await T.callFrom('kept', '/workspace/chats').catch((e) => e.constructor.name)).chats], [true, ['new']]);

    const B = await newTab();
    await B.signInWithKey('user2', ben.key);
    await B.openCopies(ben.who);
    check('3 another account on this device finds nothing', await B.callFrom('kept', '/workspace/chats').then(() => 'copy', (e) => e instanceof B.NotKept), true);
    D.idb.set(`copies|${ben.who.accountId}:/workspace/chats`, D.idb.get(`copies|${anna.who.accountId}:/workspace/chats`));
    check('3 … and cannot open a foreign copy put under its name', await B.callFrom('kept', '/workspace/chats').then(() => 'copy', (e) => e instanceof B.NotKept), true);
  }

  /* ══ 4. Files ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const bytes = (n, size = 1000) => new Uint8Array(size).fill(n);
    check('4 a file is kept as it came, with its epoch', [await M.keepFile('f1', bytes(1), 3), (await M.keptFile('f1')).epoch, (await M.keptFile('f1')).bytes.length, await M.keptFile('nix')], [true, 3, 1000, null]);
    check('4 a too large or empty one is not — unless something wants it pinned', [await M.keepFile('big', new Uint8Array(M.FILE_MAX + 1)), await M.keepFile('empty', new Uint8Array(0)), await M.keepFile('big', new Uint8Array(M.FILE_MAX + 1), 1, 'world:w')], [false, false, true]);
    await M.keepFile('f2', bytes(2)); await M.keepFile('f3', bytes(3));
    check('4 pinning what is here: its size; what is not here has to be fetched', [await M.pinFile('f2', 'world:w'), await M.pinFile('f2', 'world:v'), await M.pinFile('nix', 'world:w')], [1000, 1000, null]);
    check('4 tidying with no room: only what nobody pinned goes', [await M.tidyFiles(Date.now(), 0), await M.keptFile('f1'), (await M.keptFile('f2')) !== null, (await M.keptFile('big')) !== null], [2, null, true, true]);
    await M.unpinFiles('world:w', new Set(['big']));
    check('4 a world without this file any more: another world still holds it', [await M.tidyFiles(Date.now(), 0), (await M.keptFile('f2')) !== null], [0, true]);
    await M.unpinFiles('world:v');
    check('4 … and when nobody does, it is an ordinary one again', [await M.tidyFiles(Date.now(), 0), await M.keptFile('f2'), (await M.keptFile('big')) !== null], [1, null, true]);
    await M.unpinFiles('world:w'); await M.dropFile('big');
    for (const [i, id] of ['o1', 'o2', 'o3'].entries()) { await M.keepFile(id, bytes(i)); const k = `copyIndex|${anna.who.accountId}:~file:${id}`; D.idb.set(k, { ...D.idb.get(k), used: 1_000_000 * (i + 1) }); }
    check('4 beyond the room the longest unused goes first', [await M.tidyFiles(4_000_000, 2000), await M.keptFile('o1'), (await M.keptFile('o3')) !== null], [1, null, true]);
    check('4 after four months without use a file goes', await M.tidyFiles(3_000_000 + 121 * 86_400_000, 1e9) >= 1, true);
    check('4 a different account sees no file', await (async () => { const T = await newTab(); await T.signInWithKey('user2', ben.key); await T.openCopies(ben.who); await M.keepFile('mine', bytes(9)); return T.keptFile('mine'); })(), null);
    check('4 before the copies are open nothing is kept', await (await newTab()).keepFile('x', bytes(1)), false);
  }

  /* ══ 5. What belongs to a world ════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const id = (n) => `cccccccc-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
    const store = (libraryId, entries) => ({ libraryId, all: () => entries });
    const pieced = (type) => ({ type, pieced: true, file: 'p', pieces: 1, pieceSize: 10 });
    const world = store('base', [
      { id: id(1), kind: 'fact', data: { pic: { file: 'a.png', type: 'image' }, from: id(20) } },
      { id: id(2), kind: 'question', data: { parts: [{ deep: [{ file: 'b.mp3', type: 'audio', library: 'lib9' }] }], source: `@${id(21).toUpperCase()}`.slice(1) } },
      { id: id(3), kind: 'fact', data: { pic: { file: 'a.png', type: 'image' }, notes: { file: 'no-type' } } }
    ]);
    const sources = store('lib9', [
      { id: id(20), kind: 'book', data: { cover: { file: 'cover.png', type: 'image' } } },
      { id: id(21), kind: 'book', data: { cover: { file: 'cover2.png', type: 'image' } } },
      { id: id(22), kind: 'book', data: { cover: { file: 'never.png', type: 'image' } } }
    ]);
    const got = M.worldFiles([{ store: world, whole: true }, { store: sources, whole: false }]);
    check('5 every picture and sound of the base, each once; of a library only what the world names', got.files.map((f) => `${f.library}/${f.file}`).sort(), ['base/a.png', 'lib9/b.mp3', 'lib9/cover.png', 'lib9/cover2.png']);
    const whole = M.worldFiles([{ store: world, whole: true }, { store: sources, whole: true }]);
    check('5 a reused base: all of it', whole.files.some((f) => f.file === 'never.png'), true);
    const media = store('base', [
      { id: id(30), kind: 'media', data: { name: 'Song', mime: 'audio/mpeg', file: pieced('audio') } },
      { id: id(31), kind: 'media', data: { name: 'Film', mime: 'video/mp4', file: pieced('video') } },
      { id: id(32), kind: 'media', data: { name: 'No file yet', mime: 'video/mp4' } }
    ]);
    const m = M.worldFiles([{ store: media, whole: true }]);
    check('5 long sound and films apart (films are a choice), a medium without a file is none', [m.files.length, m.sounds.map((x) => x.name), m.films.map((x) => x.name)], [0, ['Song'], ['Film']]);
    check('5 … a file without its library is fetched from where the entry lies', m.sounds[0]?.file.library, 'base');
  }

  /* ══ 6. The learner’s progress ═════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const pair = await M.newWrapPair();
    const intake = await M.newWrapPair();
    const holder = { kind: 'role', roleId: 'r-anna', wrapPublicKey: pair.publicKey, wrapPrivate: async () => pair.privateKey };
    const target = { areaId: 'area', intake: intake.publicKey };
    const card = (key) => ({ key, question: key, direction: '', fingerprint: `fp-${key}`, template: 't', prompt: [], answer: { form: 'flash', back: [] }, explain: [], varies: false, requires: [] });
    const open = async (K) => { const l = new K.Learner('lib', holder, target); l.subscribe(() => undefined); await l.load(); return l; };
    const tab = async () => { const T = await newTab(); await T.signInWithKey('user1', anna.key); await T.openCopies(anna.who); return T; };
    const gets = () => service.log.filter((l) => l.startsWith('GET /workspace/learn/batches'));

    const writer = await open(await tab());
    for (const k of ['q1', 'q2']) { writer.record(card(k), 1); await writer.flush(); }
    const T1 = await tab();
    const one = await open(T1);
    check('6 the whole progress is kept on this device', [one.progress.answers.size, await one.keepHere()], [2, true]);
    check('6 … sealed', [...D.idb].filter(([k]) => k.includes('~learner:')).every(([k, v]) => k.startsWith('copyIndex|') || v.sealed instanceof Uint8Array), true);

    writer.record(card('q3'), 1); await writer.flush();
    service.clock += 3_600_000; /* so the first two are older than the margin */
    const at = gets().length;
    service.batches.forEach((b, i) => { if (i < 2) b.createdAt = new Date(service.clock - 7_200_000).toISOString(); });
    const T2 = await tab();
    const two = await open(T2);
    await rest();
    const asked = gets().slice(at);
    check('6 the next opening asks only for what came since — and has everything', [two.progress.answers.size, asked.length, asked.every((l) => l.includes('since='))], [3, 1, true]);

    /* Without a network the key comes from the sign-in on the device (`core/away.ts`); here the service goes away right after it. */
    const T3 = await tab(); service.off = true;
    const three = await open(T3);
    check('6 without a network the progress is there', three.progress.answers.size >= 2, true);
    three.record(card('q4'), 1); await three.flush();
    check('6 … an answer waits here', three.waiting > 0, true);
    service.off = false; const T4 = await tab(); service.off = true;
    const four = await open(T4);
    check('6 … and counts after the next start, still without a network', JSON.stringify([...four.progress.answers.values()]).includes('q4'), true);
    service.off = false;
    const n = service.batches.length;
    await four.flush(); await rest();
    const five = await open(await tab());
    await five.flush(); await rest();
    check('6 the network is back: it goes out, once', [service.batches.length - n, (await open(await tab())).progress.answers.size], [1, 4]);
    check('6 the copy asks from five minutes before its last reading; after two weeks the whole once more',
      [M.askSince({ since: '2026-12-20T10:00:00.000Z' }), M.stale({ wholeAt: 0 }, 14 * 86_400_000), M.stale({ wholeAt: 0 }, 14 * 86_400_000 + 1)], ['2026-12-20T09:55:00.000Z', false, true]);
  }

  /* ══ 2b. Tidying, clearing, signing out, the strict mode ═══════════════════════════════════════════════════════════════════════ */
  {
    const mine = (s) => [...D.idb.keys()].filter((k) => k.startsWith(`${s}|${anna.who.accountId}:`));
    const size = await M.copiesSize(anna.who.accountId);
    check('2 how much lies here: answers and files apart', [size.answers > 0, size.files > 0], [true, true]);
    await M.call('/workspace/chats'); await rest();
    await M.clearCopies(anna.who.accountId);
    check('2 „clear temporary copies": the answers are gone, the files are their own button', [mine('copies').length, mine('files').length > 0], [0, true]);
    await M.call('/workspace/chats'); await rest();
    check('2 … and the next answer is kept again', mine('copies').length, 1);
    for (const [i, p] of ['/workspace/roles', '/workspace/libraries', '/workspace/calendars'].entries()) {
      service.answers.set(p, { p }); await M.call(p); await rest();
      const k = `copyIndex|${anna.who.accountId}:${p}`; D.idb.set(k, { ...D.idb.get(k), used: 1_000_000 + i, size: 100 });
    }
    D.idb.delete(`copyIndex|${anna.who.accountId}:/workspace/chats`); D.idb.delete(`copies|${anna.who.accountId}:/workspace/chats`);
    for (const k of [...D.idb.keys()]) if (/^(copies|copyIndex)\|/.test(k) && (k.includes(ben.who.accountId) || k.includes('~learner'))) D.idb.delete(k);
    check('2 beyond the room the longest unused goes first', [await M.tidyCopies(1_000_010, 200), mine('copies').map((k) => k.split(':')[1]).sort()], [1, ['/workspace/calendars', '/workspace/libraries']]);
    check('2 after two months without use a copy goes', await M.tidyCopies(1_000_010 + 61 * 86_400_000), 2);

    await M.call('/workspace/chats'); await rest();
    await M.forgetCopies(anna.who.accountId);
    check('2 signing out: nothing of this account stays, answers or files', ['copies', 'copyIndex', 'files'].map((s) => mine(s).length), [0, 0, 0]);
    await M.call('/workspace/chats'); await rest();
    check('2 … and nothing is written any more', mine('copies').length, 0);
    let left = 0;
    for (let ticks = 0; ticks < 12; ticks += 1) {
      const Q = await newTab();
      await Q.signInWithKey('user1', anna.key); await Q.openCopies(anna.who);
      await Q.call('/workspace/chats');
      for (let i = 0; i < ticks; i += 1) await Promise.resolve();
      await Q.forgetCopies(anna.who.accountId); await rest();
      left += mine('copies').length + mine('copyIndex').length;
    }
    check('2 … nor when the sign-out falls into the writing of an answer: no copy, no note', left, 0);

    const S = await newTab();
    await S.signInWithKey('user1', anna.key); await S.openCopies(anna.who); await S.call('/workspace/chats'); await rest();
    const strict = { ...anna.who, keyKeeping: 'tab' };
    check('2 the strict mode keeps nothing — and removes what was here', [mine('copies').length, await S.openCopies(strict), await rest().then(() => mine('copies').length)], [1, false, 0]);
    await S.call('/workspace/chats'); await rest();
    check('2 …', mine('copies').length, 0);
  }

  /* ══ 7. What loads, the network, the picture first ═════════════════════════════════════════════════════════════════════════════ */
  {
    const L = M.loading;
    const p = (id, status) => ({ id, status });
    check('7 the phase to speak of: what failed, otherwise what loads', [L.currentPhase([p('a', 'done'), p('b', 'now'), p('c', 'wait')])?.id, L.currentPhase([p('a', 'now'), p('b', 'failed')])?.id, L.currentPhase([p('a', 'done')])], ['b', 'b', null]);
    check('7 a part only where something is counted', [L.partOf(3, 12), L.partOf(20, 12), L.partOf(0, null), L.partOf(0, 0)], [0.25, 1, null, null]);
    L.resetSessions();
    const s = L.sessionOf('room:1', 1000);
    L.notePhases(s, [p('keys', 'now'), p('chat', 'wait')], 1000);
    L.notePhases(s, [p('keys', 'done'), p('chat', 'now')], 2500);
    check('7 measured times, never invented ones', [L.phaseMs(s, 'keys'), L.phaseMs(s, 'chat')], [1500, null]);
    check('7 under 300 ms nothing is shown', [L.layerVisible(s, 1299), L.layerVisible(s, 1300)], [false, true]);

    const heard = [];
    const off = M.onReach(() => heard.push(M.reachable()));
    service.off = true; await M.call('/workspace/x').catch(() => undefined); await M.call('/workspace/x').catch(() => undefined);
    service.off = false; await M.call('/workspace/x').catch(() => undefined);
    off();
    check('7 the network: told once when it goes and once when it is back (a „no" is an answer)', heard, [false, true]);

    const ran = [];
    M.afterPaint(() => ran.push('no page: at once'));
    const frames = [];
    globalThis.document = { visibilityState: 'visible', addEventListener: (_n, f) => { globalThis.__hide = f; } };
    globalThis.window = { addEventListener: () => undefined };
    globalThis.requestAnimationFrame = (f) => { frames.push(f); return frames.length; };
    globalThis.cancelAnimationFrame = (n) => { frames[n - 1] = () => undefined; };
    const after = M.afterPaint(() => ran.push('work'));
    check('7 first the picture: the work waits', [ran, after.waiting], [['no page: at once'], true]);
    frames[0](); ran.push('picture'); await new Promise((r) => setTimeout(r, 5));
    check('7 … runs after it', [ran.slice(1), after.waiting], [['picture', 'work'], false]);
    const now = M.afterPaint(() => ran.push('flushed')); now.flush(); now.flush();
    check('7 the next tap needs it: at once, and only once', ran.slice(3), ['flushed']);
    M.afterPaint(() => ran.push('late')); await new Promise((r) => setTimeout(r, 300));
    check('7 no picture comes: a quarter of a second at most', ran.slice(4), ['late']);
    M.afterPaint(() => ran.push('hidden')); globalThis.document.visibilityState = 'hidden'; globalThis.__hide();
    check('7 the page goes to the background: at once, nothing is lost', ran.slice(5), ['hidden']);
    for (const g of ['document', 'window', 'requestAnimationFrame', 'cancelAnimationFrame', '__hide']) delete globalThis[g];

    const wednesday = new Date(2026, 11, 16, 14, 30);
    const days = (r) => [r.from.getDate(), r.from.getHours(), Math.round((r.to - r.from) / 86_400_000)];
    check('7 the calendar opens with its last view, otherwise the week (a phone: the list) — whole days', [days(M.openingRange('day', false, wednesday)), days(M.openingRange('', false, wednesday)), days(M.openingRange('nonsense', true, wednesday))], [[16, 0, 1], [14, 0, 7], [16, 0, 30]]);

    const chat = (chatId, lastMessageAt, unread = 0, archived = false) => ({ chatId, lastMessageAt, unread, preferences: { archived } });
    check('7 the conversations made ready: with news first, then the latest; never archived or empty ones', M.likelyNext([chat('old', '2026-01-01'), chat('late', '2026-12-01'), chat('news', '2026-06-01', 2), chat('gone', '2026-12-19', 1, true), chat('empty', null)], 3).map((c) => c.chatId), ['news', 'late', 'old']);
  }

  /* ══ 8. Loading ahead by choice, and who goes first ═══════════════════════════════════════════════════════════════════════════════ */
  {
    const world = { busy: false, mode: 'light', now: 1000, online: true };
    const env = { quiet: (run) => queueMicrotask(run), idle: (run) => queueMicrotask(run), online: () => world.online, local: false, thrifty: () => false, hidden: () => false, now: () => world.now, busy: () => world.busy, wanted: (least) => M.preloads(least, world.mode) };
    const make = () => {
      const a = M.createAhead(env);
      const begun = [];
      const task = (key, when, least) => ({ key, kind: 'data', when, ...(least === undefined ? {} : { least }), run: () => { begun.push([key, M.lanes.laneNow()].join(' ')); return Promise.resolve(); } });
      return { a, begun, task };
    };
    {
      const { a, begun, task } = make();
      world.busy = true;
      a.offer([task('auto', 'auto'), task('full', 'idle', 'full'), task('light', 'idle'), task('soon', 'soon'), task('next', 'next')]);
      await rest();
      check('8 somebody waits for an answer: only what belongs to the open view begins', begun, ['next now']);
      world.busy = false; a.wake(); await rest();
      check('8 nobody waits: first what was prepared, last what the app does by itself — each in its layer', begun.slice(1), ['soon ahead', 'light ahead', 'auto auto']);
      check('8 what was not chosen stays out', a.state().waiting, ['full']);
      world.mode = 'full'; a.wake(); await rest();
      check('8 „everything" is chosen: it goes on at once', begun.slice(4), ['full ahead']);
    }
    {
      const { a, begun, task } = make();
      world.mode = 'off';
      a.offer([task('light', 'idle'), task('soon', 'soon'), task('auto', 'auto')]); await rest();
      check('8 „nothing": no choice is prepared; the running lesson and the automatic things go on', begun, ['soon ahead', 'auto auto']);
      world.mode = 'light'; world.busy = true;
      const b = make();
      b.a.offer([b.task('held', 'idle')]); await rest();
      check('8 held back', b.begun, []);
      world.now += 30_000; b.a.wake(); await rest();
      check('8 … but not for ever', b.begun, ['held ahead']);
      b.a.reset(); a.reset();
    }
    check('8 the choice: nothing, unless something known was chosen', [M.readPreload(null), M.readPreload('x'), M.readPreload('light'), M.readPreload('full'), M.preloads('light', 'off'), M.preloads('full', 'light'), M.preloads('light', 'full')], ['off', 'off', 'light', 'full', false, false, true]);

    /* The lanes themselves, at the one way to the service. */
    {
      const { lanes } = M;
      const settled = () => new Promise((r) => setTimeout(r, 200));
      await settled();
      check('8 nobody asks: quiet', lanes.busy(), false);
      let release;
      service.hold = new Promise((r) => { release = r; });
      service.answers.set('/workspace/notifications', { a: 1 });
      service.answers.set('/workspace/libraries', { a: 1 });
      const low = lanes.asLane('ahead', () => M.call('/workspace/libraries'));
      await rest();
      check('8 a question asked ahead holds nobody back', lanes.busy(), false);
      const asked = M.call('/workspace/notifications');
      check('8 a question somebody waits for does', [lanes.busy(), lanes.laneNow()], [true, 'now']);
      let woke = 0;
      const off = lanes.onQuiet(() => { woke += 1; });
      release(); service.hold = null;
      await Promise.all([low, asked]);
      check('8 right after an answer often comes the next question: still busy', lanes.busy(), true);
      await settled();
      check('8 then it is quiet, and who waits is told once', [lanes.busy(), woke], [false, 1]);
      service.answers.delete('/workspace/libraries');
      await lanes.asLane('ahead', () => M.call('/workspace/libraries')).catch(() => undefined);
      await M.call('/workspace/libraries').catch(() => undefined);
      await settled();
      check('8 a refusal ends the wait too', lanes.busy(), false);
      off();
      let ran = 0;
      M.automatic('x', () => { ran += 1; }); M.automatic('x', () => { ran += 1; throw new Error('quiet'); });
      check('8 automatic: not at once', ran, 0);
      for (let i = 0; i < 40 && ran < 2; i += 1) await new Promise((r) => setTimeout(r, 25));
      check('8 automatic: every call runs once, a failure harms nobody', ran, 2);
      M.resetAhead();
    }

    /* What is made ready of the conversations. */
    const row = (n, over = {}) => ({ chatId: 'c' + n, areaId: 'a', lastMessageAt: `2026-12-${String(n).padStart(2, '0')}`, unread: 0, preferences: { archived: false }, ...over });
    const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => row(n));
    const keys = (where, mode, current) => M.chatTasks(null, rows, where, mode, current).map((t) => t.key.replace('/workspace/chat/', '').replace(/:2026.*$/, ''));
    check('8 conversations, nothing chosen', [keys('start', 'off'), keys('list', 'off')], [[], []]);
    check('8 a little: one question, the newest message of each — five once the list is open', [keys('start', 'light'), keys('list', 'light')], [['chats-latest:1'], ['chats-latest:5']]);
    check('8 everything: at the start the six likeliest, in the list all but the open one', [keys('start', 'full').length, keys('list', 'full', 'c8').length, keys('list', 'full', 'c8').includes('chat:c8')], [7, 8, false]);

    /* A room that was never opened, from the list and the newest messages. */
    const msg = (id, at, epoch = 1) => ({ messageId: id, createdAt: at, epoch, authorRoleId: null, authorSeatId: null, bodySealed: 'x', deletedAt: null });
    const ids = (list) => list.map((m) => m.messageId);
    check('8 newer messages are put behind an older page when they reach it', ids(M.withNewest([msg('1', 'a'), msg('2', 'b')], [msg('2', 'b'), msg('3', 'c')])), ['1', '2', '3']);
    check('8 … and left out when something is missing between', ids(M.withNewest([msg('1', 'a')], [msg('8', 'x'), msg('9', 'y')])), ['1']);
    const member = (roleId, kind, ...capabilities) => ({ roleId, kind, wrapPublicKey: '', capabilities });
    const room = M.roomOfRow({ ...row(1), kind: 'seat', seatId: 's', seatName: 'Anna Example', seats: 1, pendingSeats: 0, names: [], members: [member('me', 'person', 'write'), member('other', 'person', 'write'), member('acc', 'account', 'admin')] }, [msg('1', 'a', 2), msg('2', 'b', 3)], (id) => id !== 'other');
    check('8 the room from the list: my writing roles, the newest epoch, whose conversation it is', [room.writers, room.currentEpoch, room.seats.map((x) => x.name), room.certifiers], [['me'], 3, ['Anna Example'], []]);

    /* The same from this device, with everything between: the answers kept sealed, a write in the conversation, a later page. */
    {
      const R = await newTab(); await R.signInWithKey('user1', anna.key); await R.openCopies(anna.who);
      const uuid = (n) => `cccccccc-0000-4000-8000-${String(n).padStart(12, '0')}`;
      const id = uuid(1), path = `/workspace/chat/${id}`;
      const line = { chatId: id, areaId: AREA, areaName: 'x', kind: 'group', createdAt: '', lastMessageAt: '2026-12-02', unread: 1, seats: 0, pendingSeats: 0, names: [], members: [member('me', 'person', 'write')] };
      service.answers.set('/workspace/chats', { chats: [line] });
      service.answers.set('/workspace/chats/hidden', { hidden: [] });
      service.answers.set('/workspace/chats/latest?take=5', { chats: [{ chatId: id, messages: [msg('n1', '2026-12-01'), msg('n2', '2026-12-02')] }] });
      const mineOnly = (role) => role === 'me';
      const opened = () => R.keptRoom(id, mineOnly).then(([found, page]) => [found.chatId, ids(page.messages)], (e) => (e instanceof R.NotKept ? 'wait' : String(e)));
      await new Promise((r) => setTimeout(r, 5));
      await R.call('/workspace/chats'); await R.call('/workspace/chats/hidden').catch(() => undefined); await rest();
      check('8 never opened and nothing loaded ahead: the service is waited for', await opened(), 'wait');
      await R.call('/workspace/chats/latest?take=5'); await rest();
      check('8 loaded ahead: the room opens from this device', await opened(), [id, ['n1', 'n2']]);
      service.answers.set(path, { ...line, seats: [], writers: [], certifiers: [], currentEpoch: 1, postingPolicy: 'members', readAt: null });
      service.answers.set(`${path}/messages`, { messages: [msg('n0', '2026-11-30'), msg('n1', '2026-12-01')] });
      await R.call(path); await R.call(`${path}/messages`); await rest();
      check('8 its last page is here too, a little older: the newer message stands behind it', await opened(), [id, ['n0', 'n1', 'n2']]);
      await new Promise((r) => setTimeout(r, 5));
      await R.call(`${path}/messages`, { method: 'POST', body: '{}' }); await rest();
      check('8 after a change of one’s own there nothing older is shown', await opened(), 'wait');
    }

    /* The earlier pages of the open one. */
    let e = M.startEarlier('m10');
    check('8 earlier: nothing here yet — the service is asked', [M.takeEarlier(e, 'm10', 2), M.earlierFrom(e, msg('m10', 'z')).messageId], [null, 'm10']);
    e = { ...e, messages: ['m7', 'm8', 'm9'].map((id) => msg(id, id)), end: true };
    check('8 earlier: another first message — not from here', M.takeEarlier(e, 'm9', 2), null);
    const one = M.takeEarlier(e, 'm10', 2), two = M.takeEarlier(one.rest, 'm8', 2);
    check('8 earlier: page after page to the beginning, no question', [ids(one.page), ids(two.page), two.rest.messages.length, M.earlierFrom(e, msg('m10', 'z'))], [['m8', 'm9'], ['m7'], 0, null]);
  }
} finally {
  await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
