/**
 * 2026-12-29 — FOR THE CHECKS OF THE ORBIS SESSION (`app-orbis-session-check`, `app-orbis-size-check`): the modules of the app in a made-up
 * browser against a made-up service in the memory, with the real seals. A "device" is a store (IndexedDB), a "tab" an instance of the modules
 * on it. The same made-up service, only shorter, as in `app-orbis-store-check.mjs`. Nothing real is ever asked.
 * A check that needs more modules of the app sets `globalThis.__orbisKitMore = (app) => 'export …'` before it imports this file.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { randomUUID } from 'node:crypto';
import { setMaxListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-session-'));
export const tidy = () => rm(workspace, { recursive: true, force: true });
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
const API = 'http://orbis.test';
export const DAY = 86_400_000;

/* -- The browser ------------------------------------------------------------------------------------------------- */
const local = new Map();
globalThis.localStorage = {
  getItem: (k) => local.get(k) ?? null, setItem: (k, v) => { local.set(k, String(v)); }, removeItem: (k) => { local.delete(k); },
  key: (i) => [...local.keys()][i] ?? null, get length() { return local.size; }, clear: () => local.clear()
};
globalThis.BroadcastChannel = undefined;
globalThis.window ??= Object.assign(new EventTarget(), { location: { hash: '' }, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout });
globalThis.document ??= Object.assign(new EventTarget(), { visibilityState: 'visible' });
/** How many listeners hang on the page: a closed session leaves none behind. */
export const listening = { count: 0 };
for (const target of [window, document]) {
  setMaxListeners(0, target);
  const add = target.addEventListener.bind(target), remove = target.removeEventListener.bind(target);
  target.addEventListener = (...a) => { listening.count += 1; add(...a); };
  target.removeEventListener = (...a) => { listening.count -= 1; remove(...a); };
}
globalThis.__disks = new Map();
export const disks = globalThis.__disks;

const stubs = {
  idb: `
const name = new URL(import.meta.url).searchParams.get('device') ?? '';
const disks = (globalThis as any).__disks as Map<string, Map<string, unknown>>;
if (!disks.has(name)) disks.set(name, new Map());
const disk = disks.get(name)!;
const at = (s: string, key: string) => s + '|' + key;
export const STORES = ['library', 'outbox', 'progress', 'offline'] as const;
export const COPY_STORES = ['copies', 'copyIndex', 'files'] as const;
export const idbGet = async <T>(s: string, key: string): Promise<T | null> => (disk.has(at(s, key)) ? structuredClone(disk.get(at(s, key))) as T : null);
export async function idbPut(s: string, key: string, value: unknown): Promise<boolean> { disk.set(at(s, key), structuredClone(value)); return true; }
export async function idbUpdate(s: string, key: string, change: (had: unknown) => unknown): Promise<boolean> { const had = disk.get(at(s, key)); const value = change(had === undefined ? null : structuredClone(had)); if (value === undefined) disk.delete(at(s, key)); else disk.set(at(s, key), structuredClone(value)); return true; }
export async function idbDelete(s: string, key: string): Promise<void> { disk.delete(at(s, key)); }
export async function idbKeys(s: string, prefix = ''): Promise<string[]> { return [...disk.keys()].filter((k) => k.startsWith(at(s, prefix))).map((k) => k.slice(s.length + 1)); }
export async function idbClear(s: string): Promise<void> { for (const k of [...disk.keys()]) if (k.startsWith(s + '|')) disk.delete(k); }
export async function idbForget(...all: readonly string[]): Promise<void> { for (const s of all) await idbClear(s); }
`,
  linkKeep: `export * from '${app}links/linkKeep.ts?real';\nexport const heldLinks = () => [];\n`
};
for (const [name, text] of Object.entries(stubs)) await writeFile(join(workspace, `${name}.ts`), text);
const entry = join(workspace, 'entry.ts');
await writeFile(entry, `
export * as session from '${app}orbis/run/openSession';
export * as layer from '${app}orbis/store/layer';
export * as stack from '${app}orbis/store/openStack';
export * as save from '${app}orbis/store/save';
export * as older from '${app}orbis/store/older';
export * as learner from '${app}orbis/store/learner';
export * as files from '${app}orbis/store/files';
export * as kept from '${app}orbis/store/kept';
export { planState } from '${app}orbis/store/planState';
export { plan, confirmBase } from '${app}orbis/import/plan';
export * as core from '${app}orbis/core/ids';
export { heights } from '${app}orbis/core/graph';
export { Ring, heldEpochAad } from '${app}core/keys';
export { aad, Field, seal, open, sealText, openText, toBase64Url, fromBase64Url, newWrapPair } from '${app}core/crypto';
export { signInWithKey, knowWho } from '${app}core/session';
export { openCopies } from '${app}core/copies';
export { remember as rememberSeat, forget as forgetSeat } from '${app}seats/seatKeep';
export { epochAad } from '${app}areas/area';
export { holderOfKeptSeat, seatHere } from '${app}cogita/holders';
${(globalThis.__orbisKitMore ?? ((_app) => ''))(app)}
`);
/* Every tab is the whole program once more, and Node never lets go of a module: the texts, most of it, are there once for all of them. */
globalThis.__texts = (path) => { const had = texts.get(path); if (had !== undefined) return had; const now = JSON.parse(readFileSync(path, 'utf8')); texts.set(path, now); return now; };
const texts = new Map();
const real = (path) => path.replace(/\?real$/, '');
const bundle = (from, to, other) => build({
  entryPoints: [from], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, to), minifyWhitespace: true,
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) },
  loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error',
  /* An older program lies in a folder without packages of its own. */
  nodePaths: [fileURLToPath(new URL('../node_modules', import.meta.url))],
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /\?real$/ }, (a) => ({ path: real(a.path) }));
    b.onResolve({ filter: /[\\/](idb|linkKeep)$/ }, (a) => ({ path: join(workspace, `${other}${/(\w+)$/.exec(a.path)[1]}.ts`) }));
    b.onLoad({ filter: /\.json$/ }, (a) => ({ contents: `module.exports = globalThis.__texts(${JSON.stringify(a.path)});`, loader: 'js' }));
  } }]
});
await bundle(entry, 'entry.mjs', '');
/** The same browser and the same service, but another version of the program: `older` is its folder `src/app/`, with `/` at the end. `more`: as `__orbisKitMore`, for it. */
export async function versionOf(older, more = () => '') {
  await writeFile(join(workspace, 'older-idb.ts'), stubs.idb);
  await writeFile(join(workspace, 'older-linkKeep.ts'), stubs.linkKeep.replaceAll(app, older));
  await writeFile(join(workspace, 'older.ts'), (await readFile(entry, 'utf8')).replace((globalThis.__orbisKitMore ?? (() => ''))(app), () => more(app)).replaceAll(app, older));
  await bundle(join(workspace, 'older.ts'), 'older.mjs', 'older-');
  return (device) => import(`${pathToFileURL(join(workspace, 'older.mjs')).href}?device=${device}&tab=${tabs += 1}`);
}
let tabs = 0;
export const tab = (device) => import(`${pathToFileURL(join(workspace, 'entry.mjs')).href}?device=${device}&tab=${tabs += 1}`);

/* -- The service --------------------------------------------------------------------------------------------------- */
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const iso = (ms) => new Date(ms).toISOString();
export const service = {
  /* `persons`: more persons of the account. `broken`: (method, path) → a status instead of an answer. `places`: `false` is a service from before the worlds of a class. */
  persons: [], as: null, off: false, slow: null, broken: null, places: true, clock: Date.now() - 10 * DAY, areas: new Map(), libraries: new Map(), batches: [], log: [], accounts: new Map(), hulls: new Map(),
  now() { return this.clock += 5; }
};
export const newArea = (over) => { const id = over.id ?? randomUUID(); service.areas.set(id, { id, read: [], write: [], keys: new Map([[1, crypto.getRandomValues(new Uint8Array(32))]]), open: false, personal: null, ...over }); return id; };
const LATEST = new Set(['values', 'position', 'suspend']);

async function answer(url, method, init) {
  const path = url.pathname, who = service.as;
  const parts = path.split('/').filter(Boolean);
  const reads = (area) => who !== null && area.read.includes(who);
  const rowOf = (l) => ({ libraryId: l.id, areaId: l.area, kind: l.kind, nameSealed: l.nameSealed, epoch: l.epoch, entries: l.entries.size, updatedAt: iso(Math.max(0, ...[...l.entries.values()].map((e) => e.at))), writes: who !== null && service.areas.get(l.area).write.includes(who) });
  const entriesOf = (l) => {
    const since = url.searchParams.get('since'), ids = url.searchParams.get('ids')?.split(',');
    const from = since === null ? null : Date.parse(since) - 2000;
    const rows = [...l.entries.values()].filter((e) => (ids !== undefined ? ids.includes(e.entryId) && e.deletedAt === null : from === null ? e.deletedAt === null : e.at >= from));
    return { now: iso(service.now()), next: null, entries: rows.map(({ at, ...e }) => ({ ...e, updatedAt: iso(at) })) };
  };
  /* As the service does it: a visitor never gets these, not even as a tombstone. */
  const forVisitors = (read) => ({ ...read, entries: read.entries.filter((e) => !['trash', 'importlog', 'proposal', 'orbis-import', 'orbis-origin'].includes(e.kind)) });
  const fileOf = (l, id) => { const f = l.files.get(id); return f === undefined ? json({ error: 'no' }, 404) : new Response(f.bytes, { status: 200, headers: { 'X-Epoch': String(f.epoch) } }); };

  if (path === '/auth/login') return json(service.accounts.get(JSON.parse(init.body).loginId));
  if (path === '/session') return who === null ? json({ error: 'no' }, 401) : json({ accountId: who });
  if (path === '/workspace/key') {
    if (method === 'POST') { const b = JSON.parse(init.body); service.hulls.set(b.deviceId, b.sealed); return json({ ok: true }); }
    const sealed = service.hulls.get(url.searchParams.get('device'));
    return sealed === undefined ? json({ error: 'none' }, 404) : json({ sealed });
  }
  if (path === '/workspace/library/features') return json({ orbis: true, ...(service.places ? { places: true } : {}) });
  if (path === '/workspace/learn/features') return json({ run: true });
  if (path === '/workspace/learn/due' && method === 'GET') return who === null ? json({ error: 'no' }, 401) : json({ now: iso(service.now()), due: [] });
  if (path === '/workspace/area' && method === 'POST') {
    const b = JSON.parse(init.body);
    if (b.personal === true && [...service.areas.values()].some((a) => a.personal === who)) return json({ error: 'there is one', verdict: 'personal-exists' }, 409);
    newArea({ read: [who], write: [who], personal: b.personal === true ? who : null, id: b.areaId });
    return json({ areaId: b.areaId });
  }
  const seat = parts[0] === 'seat' ? seats.get(parts[1]) : undefined;
  if (seat !== undefined && parts.length === 2) return json({ seatId: seat.seatId, areaId: PUBLIC, seatKeySealed: seat.seatKeySealed, epoch: 1, ownNameSealed: seat.ownNameSealed, expiresAt: null, grants: seat.grants, submitted: [], forms: [], roles: { held: [], bundle: null } });
  if (seat !== undefined && parts[2] === 'chats') return json({ seatId: seat.seatId, identity: seat.identity, chats: [] });
  if (seat !== undefined && parts[2] === 'identity' && method === 'POST') { if (parts.length === 3) { seat.identity ??= JSON.parse(init.body); seat.made += 1; } return json({ identity: seat.identity }); }
  if (seat !== undefined && parts[2] === 'library') {
    const l = service.libraries.get(parts[3]);
    if (l === undefined || !seat.grants.some((g) => g.areaId === l.area)) return json({ error: 'no' }, 404);
    return parts.length === 4 ? json({ ...rowOf(l), writes: false }) : parts[4] === 'entries' ? json(forVisitors(entriesOf(l))) : fileOf(l, parts[5]);
  }
  if (parts[0] === 'seat' && parts.length === 2) return json({ seatId: `seat-${parts[1]}`, areaId: PUBLIC, grants: [] });
  /* Somebody with a personal link: their own batches of any library, wherever they may still go. */
  if (parts[0] === 'seat' && parts[2] === 'learn') {
    const mineOf = (b) => b.holderSeatId === `seat-${parts[1]}`;
    if (method === 'POST') {
      const { batches } = JSON.parse(init.body);
      for (const b of batches) if (!service.batches.some((x) => x.batchId === b.batchId)) {
        if (LATEST.has(b.kind)) service.batches = service.batches.filter((x) => !(x.kind === b.kind && x.libraryId === b.libraryId && mineOf(x)));
        service.batches.push({ ...b, holderSeatId: `seat-${parts[1]}`, at: service.now() });
      }
      return json({ stored: batches.map((b) => b.batchId) });
    }
    const since = url.searchParams.get('since'), kinds = url.searchParams.get('kinds')?.split(',');
    const mine = service.batches.filter((b) => mineOf(b) && (url.searchParams.get('libraryId') === null || b.libraryId === url.searchParams.get('libraryId')) && (since === null || b.at >= Date.parse(since)) && (kinds === undefined || kinds.includes(b.kind)));
    return json({ now: iso(service.now()), forArea: false, more: false, next: null, batches: mine.map((b) => ({ ...b, key: b.keyForHolder, createdAt: iso(b.at) })) });
  }
  if (path === '/workspace/libraries') {
    if (method === 'GET') return json({ libraries: [...service.libraries.values()].filter((l) => reads(service.areas.get(l.area))).map(rowOf) });
    const b = JSON.parse(init.body);
    service.libraries.set(b.libraryId, { id: b.libraryId, area: b.areaId, kind: b.kind, nameSealed: b.nameSealed, epoch: b.epoch, entries: new Map(), files: new Map(), staged: new Map() });
    return json({ ok: true });
  }
  if (path === '/workspace/areas') return who === null ? json({ error: 'no' }, 401) : json({ areas: [...service.areas.values()].filter((a) => a.read.includes(who)).map((a) => ({ areaId: a.id, personal: a.personal === who })) });
  if (parts[1] === 'area' && parts[3] === 'keys') {
    const area = service.areas.get(parts[2]);
    if (!reads(area)) return json({ error: 'no' }, 404);
    return json({ keys: await Promise.all([...area.keys].map(async ([epoch, key]) => ({ epoch, roleId: `role-${who}`, sealedBlob: '', sealedHeld: T.toBase64Url(await T.seal(roleKeys[who], T.heldEpochAad(area.id, epoch), key)) }))) });
  }
  if (parts[0] === 'area' && parts[2] === 'key') {
    const area = service.areas.get(parts[1]);
    if (!area.open) return json({ error: 'no' }, 404);
    const epoch = Number(url.searchParams.get('epoch') ?? 1);
    return area.keys.has(epoch) ? json({ areaId: area.id, epoch, key: T.toBase64Url(area.keys.get(epoch)) }) : json({ error: 'no' }, 404);
  }
  if (path === '/workspace/learn/batches') {
    if (who === null) return json({ error: 'no' }, 401);
    if (method === 'POST') {
      const { batches } = JSON.parse(init.body);
      for (const b of batches) {
        if (b.holderRoleId !== `person-${who}`) return json({ error: 'not yours' }, 403);
        /* The answers of anybody go to their own area only: never where somebody else reads. */
        if (service.areas.get(b.areaId)?.personal !== who) return json({ error: 'area', verdict: 'area' }, 403);
        if (!service.libraries.has(b.libraryId) || b.sealed.length > 700 * 1024) return json({ error: 'no' }, 400);
      }
      for (const b of batches) if (!service.batches.some((x) => x.batchId === b.batchId)) {
        if (LATEST.has(b.kind)) service.batches = service.batches.filter((x) => !(x.kind === b.kind && x.libraryId === b.libraryId && x.areaId === b.areaId && x.holderRoleId === b.holderRoleId));
        service.batches.push({ ...b, at: service.now() });
      }
      return json({ stored: batches.map((b) => b.batchId) });
    }
    const since = url.searchParams.get('since'), kinds = url.searchParams.get('kinds')?.split(',');
    const of = url.searchParams.get('libraryId');
    const mine = service.batches.filter((b) => (of === null || b.libraryId === of) && (b.holderRoleId === `person-${who}` || service.persons.includes(b.holderRoleId)) && (since === null || b.at >= Date.parse(since)) && (kinds === undefined || kinds.includes(b.kind)));
    return json({ now: iso(service.now()), forArea: false, more: false, next: null, batches: mine.map((b) => ({ ...b, holderSeatId: null, key: b.keyForHolder, createdAt: iso(b.at) })) });
  }
  if (parts[0] === 'library') {
    const l = service.libraries.get(parts[1]);
    if (l === undefined || !service.areas.get(l.area).open) return json({ error: 'no' }, 404);
    return parts[2] === 'open' ? json({ libraryId: l.id, areaId: l.area, nameSealed: l.nameSealed, nameEpoch: l.epoch, voices: null, ...forVisitors(entriesOf(l)) }) : fileOf(l, parts[3]);
  }
  if (parts[1] === 'library') {
    const l = service.libraries.get(parts[2]), area = l === undefined ? undefined : service.areas.get(l.area);
    if (area === undefined || !reads(area)) return json({ error: 'no' }, 404);
    if (method === 'GET' && parts[3] === 'files') return json({ total: 0, quota: 1, files: [...l.files].map(([fileId, f]) => ({ fileId, createdAt: iso(f.at), size: f.bytes.length })) });
    if (method === 'GET') return parts[3] === 'entries' ? json(entriesOf(l)) : fileOf(l, parts[4]);
    if (!area.write.includes(who)) return json({ error: 'no' }, 403);
    if (parts[3] === 'file' && method === 'PUT') { l.files.set(parts[4], { bytes: new Uint8Array(await init.body.arrayBuffer()), epoch: Number(url.searchParams.get('epoch')), at: service.now() }); return json({ ok: true }); }
    if (parts[3] === 'file' && method === 'DELETE') return l.files.delete(parts[4]) ? json({ deleted: true }) : json({ error: 'no' }, 404);
    if (path.endsWith('/files/remove')) return json({ deleted: JSON.parse(init.body).ids.filter((id) => l.files.delete(id)).length });
    if (parts[4] === 'save') {
      const b = JSON.parse(init.body);
      if (parts[5] === 'stage') { const token = b.token ?? randomUUID(); l.staged.set(token, [...(l.staged.get(token) ?? []), b]); return json({ token }); }
      const all = b.stage === undefined ? [b] : l.staged.get(b.stage);
      const entries = all.flatMap((x) => x.entries), remove = all.flatMap((x) => x.remove ?? []);
      if (entries.some((e) => (l.entries.get(e.entryId)?.version ?? 0) !== e.version)) return json({ error: 'stale', verdict: 'stale' }, 409);
      const at = service.now();
      for (const e of entries) l.entries.set(e.entryId, { entryId: e.entryId, kind: e.kind, epoch: e.epoch, sealed: e.sealed, version: e.version + 1, createdAt: iso(at), at, deletedAt: null, publishedAt: null, publishedAs: null });
      for (const r of remove) { const had = l.entries.get(r.entryId); l.entries.set(r.entryId, { ...had, sealed: null, version: r.version + 1, at, deletedAt: iso(at) }); }
      return json({ saved: entries.length, entries: entries.map((e) => ({ entryId: e.entryId, version: e.version + 1, updatedAt: iso(at) })), removed: [] });
    }
  }
  return json({ error: `unknown ${method} ${path}` }, 404);
}
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  if (url.origin !== API) throw new Error(`refused: ${url.href}`);
  const method = init.method ?? 'GET';
  service.log.push(`${method} ${url.pathname}`);
  if (service.off) throw new TypeError('offline');
  if (service.slow !== null) await service.slow(method, url.pathname);
  const status = service.broken?.(method, url.pathname) ?? null;
  if (status !== null) return json({ error: 'broken' }, status);
  return answer(url, method, init);
};

/* -- People ---------------------------------------------------------------------------------------------------------- */
export const T = await tab('tools');
export const roleKeys = { anna: new Uint8Array(32).fill(1) };
export const HOME = newArea({ read: ['anna'], write: ['anna'], personal: 'anna' });
export const PUBLIC = newArea({ read: ['anna'], write: ['anna'], open: true });
{
  const accountId = '00000001-0000-4000-8000-000000000001', key = new Uint8Array(32).fill(11), master = new Uint8Array(32).fill(101);
  service.accounts.set('anna', { accountId, loginId: 'anna', keyKeeping: 'kept', key, masterKeySealed: T.toBase64Url(await T.seal(key, T.aad('kernel', 'account', accountId, T.Field.AccountMasterKey, 1), master)) });
}
const pair = await T.newWrapPair();
export const anna = { kind: 'role', roleId: 'person-anna', wrapPublicKey: pair.publicKey, wrapPrivate: () => Promise.resolve(pair.privateKey) };
/** A tab of Anna, with the copies of her account open. */
export const signedIn = async (device, version = tab) => {
  const M = await version(device);
  service.as = 'anna';
  const account = service.accounts.get('anna');
  await M.signInWithKey('anna', account.key);
  await M.openCopies(account);
  return { M, ring: M.Ring.ofRoles([{ role: { id: 'role-anna' }, key: roleKeys.anna }]), holder: anna };
};
/** A tab of somebody without an account. */
export const visiting = async (device, id = 'somebody', version = tab) => { service.as = null; return { M: await version(device), ring: null, holder: { kind: 'local', id } }; };
export const pause = (ms = 30) => new Promise((r) => setTimeout(r, ms));

/* -- Personal links ----------------------------------------------------------------------------------------------------- */
const seats = new Map();
/** The person of a personal link, as the service has them. `hold()`: this browser keeps the link. `grants`: areas it reads. */
export async function newSeat(token, name, grants = []) {
  const seatId = `seat-${token}`, seatKey = crypto.getRandomValues(new Uint8Array(32)), linkKey = crypto.getRandomValues(new Uint8Array(32)), text = T.toBase64Url;
  const one = {
    token, seatId, identity: null, made: 0,
    seatKeySealed: text(await T.seal(linkKey, T.aad('seat', 'access', seatId, T.Field.SeatKey, 1), seatKey)),
    ownNameSealed: text(await T.sealText(seatKey, T.aad('seat', 'own_name', seatId, T.Field.SeatOwnName, 1), name)),
    grants: await Promise.all(grants.map(async (areaId) => ({ areaId, areaName: 'x', epoch: 1, sealed: text(await T.seal(seatKey, T.epochAad(areaId, 1), service.areas.get(areaId).keys.get(1))) }))),
    hold: (M) => { window.localStorage = globalThis.localStorage; M.rememberSeat(token, linkKey, null); }
  };
  seats.set(token, one);
  return one;
}

/* -- Making worlds ------------------------------------------------------------------------------------------------------ */
/** An import, as the page of an author does it. Back: the state of the layer. */
export async function imports({ M, ring }, library, documents) {
  const opened = await M.stack.openStack(ring, library);
  if ('fault' in opened) throw new Error(`Cannot open: ${JSON.stringify(opened.fault)}`);
  const { stack } = opened;
  const state = M.planState(stack, new M.stack.Contents(stack));
  const p = documents === null ? await M.confirmBase(state) : await M.plan(documents, state);
  if (p.errors.length > 0) throw new Error(`Import: ${JSON.stringify(p.errors, null, 1).slice(0, 2000)}`);
  if (p.change === null) return stack.top;
  const saved = await M.save.commit(stack.top, p.change);
  if (!saved.ok) throw new Error(`Save: ${JSON.stringify(saved)}`);
  return saved.layer;
}

/** Random numbers that are the same in every run. */
export const seeded = (seed) => ({ next: () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } });

export const score = { passed: 0, failed: 0 };
export const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { score.passed += 1; console.log(`ok   ${name}${process.env.TIMES ? `  ${Math.round(performance.now())}` : ''}`); }
  else { score.failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 1500)}\n  want ${JSON.stringify(want)?.slice(0, 1500)}`); }
};
