/**
 * 2026-12-29 — THE STORE OF ORBIS (`orbis/store/`, documentation/orbis/ARCHITECTURE.md sections 2, 3 and 5) against a made-up service in
 * the memory, with the real seals. A „device" is a store (IndexedDB), a „tab" an instance of the modules on it. Nothing real is ever asked.
 *
 *   1  entries and files: the round trip of every kind, the exact places in the seals, a foreign key, a damaged and an exchanged file
 *   2  saving: all or nothing, refused, interrupted at every step, two devices at once, the same content twice, large imports
 *   3  taking back, several times, after another device, and what interrupted saves leave (`sweep`)
 *   4  a stack of three layers by three different ways, circles, faults, the memory
 *   5  visitors, links, seats: what is public, never an import
 *   6  answers: the own area only, base answers under the base, two devices, offline, without an account, Cogita beside it
 *   7  what was computed, kept: size and versions
 *   8  older services
 *
 *   node scripts/app-orbis-store-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-store-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
const API = 'http://orbis.test';
if (process.env.TIMES) console.log('start', performance.now());
const DAY = 86_400_000;

/* -- The browser ------------------------------------------------------------------------------------------------- */
const local = new Map();
globalThis.localStorage = {
  getItem: (k) => local.get(k) ?? null, setItem: (k, v) => { local.set(k, String(v)); }, removeItem: (k) => { local.delete(k); },
  key: (i) => [...local.keys()][i] ?? null, get length() { return local.size; }, clear: () => local.clear()
};
globalThis.BroadcastChannel = undefined;
globalThis.__disks = new Map();
globalThis.__held = { links: [], linkKeys: new Map(), seats: [], seatKeys: new Map() };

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
export async function idbDelete(s: string, key: string): Promise<void> { disk.delete(at(s, key)); }
export async function idbKeys(s: string, prefix = ''): Promise<string[]> { return [...disk.keys()].filter((k) => k.startsWith(at(s, prefix))).map((k) => k.slice(s.length + 1)); }
export async function idbClear(s: string): Promise<void> { for (const k of [...disk.keys()]) if (k.startsWith(s + '|')) disk.delete(k); }
export async function idbForget(...all: readonly string[]): Promise<void> { for (const s of all) await idbClear(s); }
`,
  /* A held link and a held seat, opened already: how they open is checked elsewhere (app-access-link-check, app-seat-…). */
  linkKeep: `export * from '${app}links/linkKeep.ts?real';\nexport const heldLinks = () => (globalThis as any).__held.links;\n`,
  linkAccess: `export * from '${app}links/linkAccess.ts?real';
export const heldProofs = async () => (globalThis as any).__held.links.map((l: any) => l.token);
export const heldAreaKey = async (areaId: string, epoch: number) => (globalThis as any).__held.linkKeys.get(areaId + ':' + epoch) ?? null;\n`,
  seatUnlock: `import { rememberSeatAreaKeys } from '${app}roles/roleBundle';
export const seatsToTry = () => (globalThis as any).__held.seats;
export const unlockSeat = async () => { rememberSeatAreaKeys((globalThis as any).__held.seatKeys); return true; };\n`
};
for (const [name, text] of Object.entries(stubs)) await writeFile(join(workspace, `${name}.ts`), text);
const entry = join(workspace, 'entry.ts');
await writeFile(entry, `
export * as features from '${app}orbis/store/features';
export * as access from '${app}orbis/store/access';
export * as files from '${app}orbis/store/files';
export * as layer from '${app}orbis/store/layer';
export * as stack from '${app}orbis/store/openStack';
export * as save from '${app}orbis/store/save';
export * as learner from '${app}orbis/store/learner';
export * as kept from '${app}orbis/store/kept';
export { faultText } from '${app}orbis/store/faults';
export { Ring, heldEpochAad } from '${app}core/keys';
export { aad, Field, seal, open, sealText, openText, toBase64Url, fromBase64Url, newWrapPair, unwrapKey } from '${app}core/crypto';
export { signInWithKey } from '${app}core/session';
export { openCopies } from '${app}core/copies';
export { loadLibraries } from '${app}library/library';
export { Learner, sealBatch, holderKey } from '${app}cogita/learn';
`);
const real = (path) => path.replace(/\?real$/, '');
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) },
  loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error',
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /\?real$/ }, (a) => ({ path: real(a.path) }));
    b.onResolve({ filter: /[\\/](idb|linkKeep|linkAccess|seatUnlock)$/ }, (a) => ({ path: join(workspace, `${/(\w+)$/.exec(a.path)[1]}.ts`) }));
  } }]
});
let tabs = 0;
if (process.env.TIMES) console.log('built', performance.now());
const tab = (device) => import(`${pathToFileURL(join(workspace, 'entry.mjs')).href}?device=${device}&tab=${tabs += 1}`);

if (process.env.TIMES) process.on('unhandledRejection', (e, p) => { console.error('UNHANDLED', e.stack.slice(0, 1500)); });
let failed = 0, passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}${process.env.TIMES ? `  ${Math.round(performance.now())}` : ''}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 1200)}\n  want ${JSON.stringify(want)?.slice(0, 1200)}`); }
};

/* -- The service --------------------------------------------------------------------------------------------------- */
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const iso = (ms) => new Date(ms).toISOString();
const service = {
  as: null, off: false, age: 'new', clock: Date.now() - 10 * DAY, areas: new Map(), libraries: new Map(), batches: [], log: [], refuse: null, cut: null, lose: null,
  accounts: new Map(), hulls: new Map(), writes: 0,
  now() { return this.clock += 5; }
};
/** An area: who reads and writes it, by account; its keys by epoch; public or not; which links and seats read it. */
const newArea = (over) => { const id = randomUUID(); service.areas.set(id, { id, read: [], write: [], keys: new Map([[1, crypto.getRandomValues(new Uint8Array(32))]]), open: false, links: [], seats: [], personal: null, ...over }); return id; };
const HIDDEN = new Set(['trash', 'importlog', 'proposal', 'orbis-import']);

async function answer(url, method, init, links) {
  const path = url.pathname, who = service.as;
  const parts = path.split('/').filter(Boolean);
  const reads = (area) => (who !== null && area.read.includes(who)) || area.links.some((l) => links.includes(l));
  const rowOf = (l) => ({ libraryId: l.id, areaId: l.area, kind: l.kind, nameSealed: l.nameSealed, epoch: l.epoch, entries: l.entries.size, writes: who !== null && service.areas.get(l.area).write.includes(who) });
  const entriesOf = (l, visitor) => {
    const since = url.searchParams.get('since'), ids = url.searchParams.get('ids')?.split(',');
    const from = since === null ? null : Date.parse(since) - 2000;
    const rows = [...l.entries.values()].filter((e) => (visitor && HIDDEN.has(e.kind) ? false : ids !== undefined ? ids.includes(e.entryId) && e.deletedAt === null : from === null ? e.deletedAt === null : e.at >= from));
    return { now: iso(service.now()), next: null, entries: rows.map(({ at, ...e }) => ({ ...e, updatedAt: iso(at) })) };
  };
  const fileOf = (l, id) => { const f = l.files.get(id); return f === undefined ? json({ error: 'no' }, 404) : new Response(f.bytes, { status: 200, headers: { 'X-Epoch': String(f.epoch) } }); };

  if (path === '/auth/login') return json(service.accounts.get(JSON.parse(init.body).loginId));
  if (path === '/session') return who === null ? json({ error: 'no' }, 401) : json({ accountId: who });
  if (path === '/workspace/key') {
    if (method === 'POST') { const b = JSON.parse(init.body); service.hulls.set(b.deviceId, b.sealed); return json({ ok: true }); }
    const sealed = service.hulls.get(url.searchParams.get('device'));
    return sealed === undefined ? json({ error: 'none' }, 404) : json({ sealed });
  }
  if (path === '/workspace/library/features') return service.age === 'old' ? new Response('', { status: 404 }) : json({ orbis: service.age === 'new' });
  if (path === '/workspace/libraries') {
    if (method === 'GET') return json({ libraries: [...service.libraries.values()].filter((l) => reads(service.areas.get(l.area))).map(rowOf) });
    const b = JSON.parse(init.body);
    if (!service.areas.get(b.areaId).write.includes(who)) return json({ error: 'no' }, 403);
    if (service.age !== 'new' && b.kind === 'orbis') return json({ error: 'migration', verdict: 'migration' }, 409);
    service.libraries.set(b.libraryId, { id: b.libraryId, area: b.areaId, kind: b.kind, nameSealed: b.nameSealed, epoch: b.epoch, entries: new Map(), files: new Map(), staged: new Map() });
    return json({ ok: true });
  }
  if (path === '/workspace/areas') return who === null ? json({ error: 'no' }, 401) : json({ areas: [...service.areas.values()].filter((a) => a.read.includes(who)).map((a) => ({ areaId: a.id, personal: a.personal === who })) });
  if (parts[1] === 'area' && parts[3] === 'keys') {
    const area = service.areas.get(parts[2]);
    if (who === null || !area.read.includes(who)) return json({ error: 'no' }, 404);
    return json({ keys: await Promise.all([...area.keys].map(async ([epoch, key]) => ({ epoch, roleId: `role-${who}`, sealedBlob: '', sealedHeld: T.toBase64Url(await T.seal(roleKeys[who], T.heldEpochAad(area.id, epoch), key)) }))) });
  }
  if (parts[0] === 'area' && parts[2] === 'key') {
    const area = service.areas.get(parts[1]);
    if (!area.open) return json({ error: 'no' }, 404);
    const epoch = Number(url.searchParams.get('epoch') ?? Math.max(...area.keys.keys()));
    return area.keys.has(epoch) ? json({ areaId: area.id, epoch, key: T.toBase64Url(area.keys.get(epoch)) }) : json({ error: 'no' }, 404);
  }
  if (path === '/workspace/learn/batches' || (parts[0] === 'seat' && parts[2] === 'learn')) {
    const seat = parts[0] === 'seat' ? parts[1] : null;
    if (seat === null && who === null) return json({ error: 'no' }, 401);
    if (method === 'POST') {
      const { batches } = JSON.parse(init.body);
      for (const b of batches) {
        const lib = service.libraries.get(b.libraryId), area = lib === undefined ? undefined : service.areas.get(lib.area);
        if (seat === null && !(b.holderRoleId === `person-${who}`)) return json({ error: 'not yours' }, 403);
        if (area === undefined || !(seat === null ? reads(area) || (area.open && lib.kind === 'orbis') : area.seats.includes(seat) || area.open)) return json({ error: 'no' }, 404);
        if (b.sealed.length > 700 * 1024) return json({ error: 'large' }, 400);
      }
      for (const b of batches) if (!service.batches.some((x) => x.batchId === b.batchId)) service.batches.push({ ...b, holderSeatId: seat, at: service.now() });
      return json({ stored: batches.map((b) => b.batchId) });
    }
    const since = url.searchParams.get('since');
    const mine = service.batches.filter((b) => b.libraryId === url.searchParams.get('libraryId') && (seat === null ? b.holderRoleId === `person-${who}` : b.holderSeatId === seat) && (since === null || b.at >= Date.parse(since)));
    return json({ now: iso(service.now()), forArea: false, more: false, next: null, batches: mine.map((b) => ({ ...b, holderRoleId: b.holderRoleId ?? null, key: b.keyForHolder, createdAt: iso(b.at) })) });
  }
  if (parts[0] === 'seat') {
    if (parts.length === 2) return json({ seatId: `id-${parts[1]}`, areaId: FORM_AREA, grants: [{ areaId: MINI_AREA, virtualAreaId: 'virtual' }] });
    const l = service.libraries.get(parts[3]);
    if (l === undefined || !service.areas.get(l.area).seats.includes(parts[1])) return json({ error: 'no' }, 404);
    return parts[4] === undefined ? json(rowOf(l)) : parts[4] === 'entries' ? json(entriesOf(l, false)) : fileOf(l, parts[5]);
  }
  if (parts[0] === 'library') {
    const l = service.libraries.get(parts[1]);
    if (l === undefined || !service.areas.get(l.area).open) return json({ error: 'no' }, 404);
    return parts[2] === 'open' ? json({ libraryId: l.id, areaId: l.area, nameSealed: l.nameSealed, nameEpoch: l.epoch, voices: null, ...entriesOf(l, true) }) : fileOf(l, parts[3]);
  }
  if (parts[1] === 'library') {
    const l = service.libraries.get(parts[2]), area = l === undefined ? undefined : service.areas.get(l.area);
    if (area === undefined || !reads(area)) return json({ error: 'no' }, 404);
    if (method === 'GET') {
      if (parts[3] === 'entries') return json(entriesOf(l, false));
      if (parts[3] === 'files') return json({ total: 0, quota: 1, files: [...l.files].map(([fileId, f]) => ({ fileId, createdAt: iso(f.at), size: f.bytes.length })) });
      return fileOf(l, parts[4]);
    }
    if (who === null || !area.write.includes(who)) return json({ error: 'no' }, 403);
    if (method === 'DELETE' && parts.length === 3) { service.libraries.delete(l.id); return json({ deleted: true }); }
    if (parts[3] === 'file' && method === 'PUT') {
      if (l.files.has(parts[4])) return json({ error: 'there' }, 409);
      l.files.set(parts[4], { bytes: new Uint8Array(await init.body.arrayBuffer()), epoch: Number(url.searchParams.get('epoch')), at: service.now() });
      return json({ ok: true });
    }
    if (parts[3] === 'file' && method === 'DELETE') return l.files.delete(parts[4]) ? json({ deleted: true }) : json({ error: 'no' }, 404);
    if (path.endsWith('/files/remove')) {
      if (service.age !== 'new') return new Response('', { status: 404 });
      const { ids } = JSON.parse(init.body);
      if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500) return json({ error: 'ids' }, 400);
      return json({ deleted: ids.filter((id) => l.files.delete(id)).length });
    }
    if (parts[4] === 'save') {
      const b = JSON.parse(init.body);
      if (parts[5] === 'stage') { const token = b.token ?? randomUUID(); l.staged.set(token, [...(l.staged.get(token) ?? []), b]); return json({ token }); }
      const all = b.stage === undefined ? [b] : l.staged.get(b.stage);
      const entries = all.flatMap((x) => x.entries), remove = all.flatMap((x) => x.remove ?? []);
      if (entries.some((e) => (l.entries.get(e.entryId)?.version ?? 0) !== e.version) || remove.some((r) => l.entries.get(r.entryId)?.version !== r.version)) return json({ error: 'stale', verdict: 'stale' }, 409);
      if (entries.some((e) => e.sealed.length > 4 * 1024 * 1024 * 4 / 3 + 100)) return json({ error: 'large' }, 400);
      const at = service.now();
      for (const e of entries) l.entries.set(e.entryId, { entryId: e.entryId, kind: e.kind, epoch: e.epoch, sealed: e.sealed, version: e.version + 1, createdAt: iso(at), at, deletedAt: null, publishedAt: null, publishedAs: null });
      for (const r of remove) { const had = l.entries.get(r.entryId); l.entries.set(r.entryId, { ...had, sealed: null, version: r.version + 1, at, deletedAt: iso(at) }); }
      service.writes += entries.length;
      return json({ saved: entries.length, entries: entries.map((e) => ({ entryId: e.entryId, version: e.version + 1, updatedAt: iso(at) })), removed: [] });
    }
  }
  return json({ error: `unknown ${method} ${path}` }, 404);
}
const NEVER = new Promise(() => {});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  if (url.origin !== API) throw new Error(`refused: ${url.href}`);
  const method = init.method ?? 'GET';
  const change = method !== 'GET' && !url.pathname.startsWith('/auth') && url.pathname !== '/workspace/key';
  service.log.push(`${method} ${url.pathname}`);
  if (service.off) throw new TypeError('offline');
  /* The tab is closed at the n-th change: before it arrives, or after it — from then on nothing of it goes on. */
  if (service.cut !== null && change) {
    service.cut.n -= 1;
    if (service.cut.n < 0 || (service.cut.n === 0 && service.cut.before)) { service.cut.hit = true; return NEVER; }
  }
  if (service.refuse?.(method, url.pathname)) return json({ error: 'said no' }, 403);
  const links = new Headers(init.headers).get('X-Recreatio-Links')?.split(',') ?? [];
  const said = await answer(url, method, init, links);
  if (service.cut !== null && change && service.cut.n === 0) { service.cut.hit = true; return NEVER; }
  if (service.lose?.(method, url.pathname)) throw new TypeError('lost');
  return said;
};

/* -- People ---------------------------------------------------------------------------------------------------------- */
const T = await tab('tools');
const roleKeys = { anna: new Uint8Array(32).fill(1), ben: new Uint8Array(32).fill(2), eve: new Uint8Array(32).fill(3) };
const ringOf = (M, who) => M.Ring.ofRoles([{ role: { id: `role-${who}` }, key: roleKeys[who] }]);
const FORM_AREA = newArea({ read: [] }), MINI_AREA = newArea({ read: [] });
const HOME = { anna: newArea({ read: ['anna'], write: ['anna'], personal: 'anna' }), ben: newArea({ read: ['ben'], write: ['ben'], personal: 'ben' }) };
let n = 0;
for (const who of ['anna', 'ben']) {
  const accountId = `0000000${n += 1}-0000-4000-8000-00000000000${n}`, key = new Uint8Array(32).fill(10 + n), master = new Uint8Array(32).fill(100 + n);
  service.accounts.set(who, { accountId, loginId: who, keyKeeping: 'kept', key, masterKeySealed: T.toBase64Url(await T.seal(key, T.aad('kernel', 'account', accountId, T.Field.AccountMasterKey, 1), master)) });
}
/** A tab of somebody, with the copies of that account open. */
const signedIn = async (device, who) => {
  const M = await tab(device);
  service.as = who;
  const account = service.accounts.get(who);
  await M.signInWithKey(who, account.key);
  await M.openCopies(account);
  return { M, ring: ringOf(M, who) };
};
const pause = (ms = 30) => new Promise((r) => setTimeout(r, ms));

/* -- A small world ----------------------------------------------------------------------------------------------------- */
const NEW = { handle: 'optics', title: { en: 'Optics', pl: 'Optyka' }, language: 'pl', audience: 'grade 8', viewpoint: 'physics' };
const skeletonText = (library, region, towers, mark = '') => JSON.stringify({ v: 1, regions: { [`${library}:${region}`]: towers.map((t) => ({
  id: `${library}:${t}`, name: `t${t}`, title: `Tower ${t}${mark}`, ways: [[1]], groups: [1, 2], x: t, y: 2.5, height: 0, minutes: 5 })) } });
const packText = (library, towers, mark = '') => JSON.stringify({ v: 1, towers: towers.map((t) => ({
  id: `${library}:${t}`, slides: [{ n: 1, name: 's', text: { en: `Light ${mark}`, pl: `Światło ${mark}` }, image: { file: 'img', mime: 'image/png', alt: 'x' } }],
  entrances: [{ n: 1, name: 'e', needs: [], slides: [] }], groups: [{ n: 1, name: 'g', title: 'G' }, { n: 2, name: 'h', title: 'H' }],
  questions: [{ n: 1, name: 'q', direct: [`${library}:${t}#1`], covers: [[`${library}:${t}#2`, 0.5]], mistakes: [{ answer: 'a', loss: { [`${library}:${t}#1`]: 0.5 } }], ask: { kind: 'text', prompt: '2 + 2' } }],
  bridges: [] })) });
const reachText = (library, towers) => JSON.stringify({ v: 1, reach: Object.fromEntries(towers.map((t) => [`${library}:${t}?1`, [[`${library}:${t}#2`, 0.5]]])), common: {} });
const towerIds = (library, towers) => towers.map((t) => `${library}:${t}`);
/** One region with its chunk, pack and reach — as an import writes it. */
const regionChange = (M, layer, towers, mark = '', over = {}) => {
  const L = layer.library, had = layer.regions.get(`${L}:1`), chunk = [...layer.chunks.values()][0];
  const chunkId = chunk?.id ?? randomUUID();
  return {
    what: `import ${mark}`,
    files: new Map([['skeleton', skeletonText(L, 1, towers, mark)], ['pack', packText(L, towers, mark)], ['reach', reachText(L, towers)]]),
    write: [
      { kind: 'orbis-world', data: { ...layer.raw.get(layer.world.id).data, next: { tower: Math.max(...towers) + 1, region: 2, inner: Math.max(...towers) * 10 } } },
      { kind: 'orbis-chunk', id: chunkId, data: { v: 1, ...M.save.newFile('skeleton'), regions: [`${L}:1`], towers: towers.length } },
      { kind: 'orbis-region', ...(had === undefined ? {} : { id: had.id }), data: { v: 1, own: { n: 1, name: 'light', parent: null, order: 1, title: 'Light', question: 'What is light?', land: [{ x: 1, y: 2, r: 3 }], chunk: chunkId },
        towers: towers.length, packs: [{ ...M.save.newFile('pack'), towers: towerIds(L, towers) }], reach: M.save.newFile('reach'), uses: [] } }
    ], ...over
  };
};
const must = (r) => { if (r.layer === undefined || r.ok === false) throw new Error(`expected a layer: ${JSON.stringify(r).slice(0, 400)}`); return r.layer; };
const why = (r) => (r.ok ? 'saved' : r.why);
const codes = (faults) => faults.map((f) => f.code);
/** Everything of a layer that counts, read by somebody fresh. */
const seen = async (M, ring, library) => {
  const layer = must(await M.layer.openLayer(ring, library));
  const { stack } = { stack: await M.stack.stackOn(ring, layer) };
  const contents = new M.stack.Contents(stack);
  const region = `${library}:1`;
  const [packs, reach] = [await contents.packs(region), await contents.reach(region)];
  return { state: layer.world.data.state, next: layer.world.data.next.tower, inner: layer.world.data.next.inner, titles: (layer.skeleton.get(region) ?? []).map((r) => r.title), text: packs.parts[0]?.value.towers.map((t) => t.slides[0].text.en) ?? [], reach: Object.keys(reach.parts[0]?.value.reach ?? {}).length,
    faults: codes([...layer.faults, ...packs.faults, ...reach.faults]), imports: layer.imports.length };
};
const stored = (library) => service.libraries.get(library);
const named = (M, layer) => { const text = JSON.stringify([...layer.raw.values()].map((e) => e.data)); return [...stored(layer.library).files.keys()].filter((id) => !text.includes(id)).length; };
const snapshot = (library) => { const l = stored(library); return { entries: new Map(l.entries), files: new Map(l.files) }; };
/** The old state again — with the times of now, so that a device that saw a later one hears of it. */
const restore = (library, s) => {
  const l = stored(library), at = service.now() + 5000;
  service.clock = at + 5000;
  const gone = [...l.entries.values()].filter((e) => !s.entries.has(e.entryId)).map((e) => [e.entryId, { ...e, sealed: null, at, deletedAt: iso(at) }]);
  l.entries = new Map([...[...s.entries].map(([id, e]) => [id, { ...e, at }]), ...gone]);
  l.files = new Map(s.files);
};
const living = (library) => [...stored(library).entries.values()].filter((e) => e.deletedAt === null).length;

try {
  const A = await signedIn('anna-pc', 'anna');
  const { M, ring } = A;

  /* ══ 1. Entries and files ═════════════════════════════════════════════════════════════════════════════════════════════ */
  check('1 the service can hold Orbis', await M.features.orbisFeatures(), { orbis: true });
  const world = await M.layer.createLayer(ring, HOME.anna, NEW);
  let layer = must(await M.layer.openLayer(ring, world));
  check('1 a new layer: its name, its world, nothing wrong', [layer.name, layer.world.data.handle, layer.world.data.state, layer.world.data.next, layer.writes, layer.whole, layer.faults], ['Optyka', 'optics', 0, { tower: 1, region: 1, inner: 1 }, true, true, []]);
  check('1 it stands in my layers and in no list of libraries', [(await M.layer.myLayers(ring)).map((l) => l.name), (await M.loadLibraries()).libraries.length], [['Optyka'], 0]);

  const first = regionChange(M, layer, [1, 2, 3], 'one');
  let saved = await M.save.commit(layer, first);
  layer = must(saved);
  const wanted = { state: 1, next: 4, inner: 30, titles: ['Tower 1one', 'Tower 2one', 'Tower 3one'], text: ['Light one', 'Light one', 'Light one'], reach: 3, faults: [], imports: 1 };
  check('1 round trip of world, region, chunk, skeleton, pack, reach and import', await seen(M, ring, world), wanted);
  check('1 what a save gives back is what a new opening reads', (() => { const say = (l) => [l.world.data, [...l.regions], [...l.chunks], [...l.skeleton], l.imports.map((i) => i.data)]; return [say(layer)]; })(),
    [await (async () => { const l = must(await M.layer.openLayer(ring, world)); return [l.world.data, [...l.regions], [...l.chunks], [...l.skeleton], l.imports.map((i) => i.data)]; })()]);

  const key = service.areas.get(HOME.anna).keys.get(1);
  const row = [...stored(world).entries.values()].find((e) => e.kind === 'orbis-region');
  const doc = JSON.parse(await T.openText(key, T.aad('library', 'entry', row.entryId, T.Field.LibraryEntry, 1), T.fromBase64Url(row.sealed)));
  check('1 an entry is sealed at exactly the place of every entry', [doc.v, doc.id === row.entryId, doc.kind, doc.data.own.name], [1, true, 'orbis-region', 'light']);
  const packRef = layer.regions.get(`${world}:1`).data.packs[0];
  const sealedFile = stored(world).files.get(packRef.file);
  const packed = await T.open(key, T.aad('library', 'file', packRef.file, T.Field.LibraryFile, 1), sealedFile.bytes);
  check('1 a file is sealed at exactly the place of every file, and is gzip', [packed[0], packed[1], new TextDecoder().decode(await M.files.gunzip(packed)) === first.files.get('pack'), packRef.bytes === sealedFile.bytes.length, packRef.hash === await M.files.hashOf(first.files.get('pack'))], [0x1f, 0x8b, true, true, true]);
  check('1 the name is sealed at the place of every name', await T.openText(key, T.aad('library', 'library', world, T.Field.LibraryName, 1), T.fromBase64Url(stored(world).nameSealed)), 'Optyka');
  check('1 at another place the same key opens nothing', await T.open(key, T.aad('library', 'file', randomUUID(), T.Field.LibraryFile, 1), sealedFile.bytes).then(() => 'open', () => 'closed'), 'closed');
  check('1 nothing of the content lies open at the service', ['optics', 'Tower', 'light', 'Optyka'].filter((w) => JSON.stringify([...stored(world).entries.values()]).includes(w) || [...stored(world).files.values()].some((f) => Buffer.from(f.bytes).includes(w))), []);

  {
    /* Eve reads the same rows with a key of her own. */
    const foreign = { ...layer.access, key: async () => new Uint8Array(32).fill(9) };
    const opened = await M.layer.openLayer(null, world, { access: foreign });
    check('1 a foreign key opens nothing', [opened.fault?.code, (await (await tab('eve')).files.readFile(foreign, packRef)).fault?.code], ['broken', 'fileLocked']);
    const E = await tab('eve');
    service.as = 'eve';
    check('1 who has no way at all is told so', (await E.layer.openLayer(ringOf(E, 'eve'), world)).fault?.code, 'noAccess');
    service.as = 'anna';
  }
  {
    const fresh = async (bytes) => { const had = sealedFile.bytes; sealedFile.bytes = bytes; const r = await (await tab('fresh')).files.readFile(layer.access, packRef); sealedFile.bytes = had; return r.fault?.code ?? 'read'; };
    const other = await T.seal(key, T.aad('library', 'file', packRef.file, T.Field.LibraryFile, 1), await M.files.gzip(new TextEncoder().encode('{"v":1,"towers":[]}')));
    const flipped = Uint8Array.from(sealedFile.bytes); flipped[40] ^= 1;
    check('1 exchanged, damaged, not packed: a named fault each', [await fresh(other), await fresh(flipped), await fresh(await T.seal(key, T.aad('library', 'file', packRef.file, T.Field.LibraryFile, 1), new Uint8Array([1, 2, 3]))), await fresh(sealedFile.bytes)], ['fileHash', 'fileLocked', 'fileBroken', 'read']);
    await pause();
    const slot = [...globalThis.__disks.get('anna-pc').keys()].find((k) => k.startsWith('files|') && k.includes(packRef.file));
    const asked = service.log.length;
    const again = await M.files.readFile(layer.access, packRef);
    check('1 the second time it comes from this device', [slot !== undefined, again.text === first.files.get('pack'), service.log.length - asked], [true, true, 0]);
    /* The copy is damaged: it is fetched anew. */
    globalThis.__disks.get('anna-pc').set(slot, structuredClone(globalThis.__disks.get('anna-pc').get([...globalThis.__disks.get('anna-pc').keys()].find((k) => k.startsWith('files|') && !k.includes(packRef.file)))));
    check('1 … a damaged copy there is not used', [(await M.files.readFile(layer.access, packRef)).text === first.files.get('pack'), service.log.length > asked], [true, true]);
  }
  {
    /* Broken entries beside good ones. */
    const s = snapshot(world), l = stored(world);
    const put = async (kind, data, v = 1) => { const id = randomUUID(); l.entries.set(id, { entryId: id, kind, epoch: 1, version: v, createdAt: iso(0), at: service.now(), deletedAt: null, publishedAt: null, publishedAs: null, sealed: T.toBase64Url(await T.sealText(key, T.aad('library', 'entry', id, T.Field.LibraryEntry, 1), JSON.stringify({ v: 1, id, kind, data }))) }); };
    await put('orbis-region', { v: 1, towers: 'many' });
    await put('orbis-region', { v: 2, own: { n: 7 } });
    await put('orbis-region', { v: 1, own: { n: 8, name: 'half', land: [{ x: 1 }], strange: 5 }, packs: [{ file: 'x' }], secret: 1 });
    await put('orbis-chunk', null);
    const odd = must(await (await tab('odd')).layer.openLayer(ringOf(T, 'anna'), world));
    check('1 broken entries are named, the rest is there', [codes(odd.faults).sort(), odd.regions.size, odd.whole, Object.keys(odd.regions.get(`${world}:8`).data)], [['broken', 'broken', 'newer', 'part', 'part'], 2, false, ['v', 'own', 'towers', 'packs', 'uses']]);
    check('1 … and nothing is saved over what was not read', [why(await M.save.commit(odd, { what: 'x', write: [] })), M.faultText(odd.faults[0]).length > 10], ['notWhole', true]);
    restore(world, s);
  }

  /* ══ 2. Saving ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  layer = must(await M.layer.openLayer(ring, world));
  const one = snapshot(world);
  const two = (l, mark = 'two') => regionChange(M, l, [1, 2, 3, 4], mark);
  {
    for (const [name, no] of [['the second file', (() => { let k = 0; return (m, p) => m === 'PUT' && p.includes('/file/') && (k += 1) === 2; })()], ['the entries', (m, p) => p.endsWith('/entries/save')]]) {
      service.refuse = no;
      const r = await M.save.commit(layer, two(layer));
      service.refuse = null;
      check(`2 ${name} refused: nothing changed, nothing left behind`, [why(r), stored(world).files.size, living(world), (await seen(M, ring, world)).state], ['refused', one.files.size, 4, 1]);
    }
    /* What the last three saves need to be taken back stays; the fourth lets the first go. */
    let l = layer;
    for (let i = 0; i < 2; i += 1) l = must(await M.save.commit(l, regionChange(M, l, [1, 2], `c${i}`)));
    service.refuse = (m, p) => p.endsWith('/files/remove') || (m === 'DELETE');
    const r = await M.save.commit(l, two(l));
    service.refuse = null;
    check('2 only the cleaning refused: saved, and it says what is left', [r.ok, r.left?.length, (await seen(M, ring, world)).state], [true, 0, 4]);
    service.refuse = (m, p) => p.endsWith('/files/remove') || (m === 'DELETE');
    const next = await M.save.commit(r.layer, regionChange(M, r.layer, [1], 'last'));
    service.refuse = null;
    check('2 … and the old files that nobody can go back to are named', [next.ok, next.left?.length > 0, named(M, next.layer) === next.left?.length], [true, true, true]);
    restore(world, one);
  }
  {
    const outcomes = [];
    let steps = 0;
    const R = await tab('reader');
    const read = () => seen(R, ringOf(R, 'anna'), world);
    globalThis.__disks.get('reader').clear();
    for (let at = 1, going = true; going && at < 40; at += 1) {
      for (const before of [true, false]) {
        restore(world, one);
        service.cut = { n: at, before, hit: false };
        const run = M.save.commit(layer, two(layer));
        await Promise.race([run, (async () => { while (service.cut?.hit !== true) await pause(2); })()]);
        await pause(5);
        const hit = service.cut.hit;
        service.cut = null;
        if (!hit) { going = false; break; }
        steps += 1;
        const got = await read();
        const orphans = named(M, must(await R.layer.openLayer(ringOf(R, 'anna'), world)));
        const early = await R.save.sweep(must(await R.layer.openLayer(ringOf(R, 'anna'), world)));
        service.clock += DAY + 1000;
        const late = await R.save.sweep(must(await R.layer.openLayer(ringOf(R, 'anna'), world)));
        const after = await read();
        outcomes.push([got.state === 1 ? got.text[0] === 'Light one' && got.next === 4 : got.state === 2 && got.text[0] === 'Light two' && got.next === 5, got.faults.length, early.removed, late.removed === orphans, late.held, JSON.stringify(after) === JSON.stringify(got), named(R, must(await R.layer.openLayer(ringOf(R, 'anna'), world)))]);
      }
    }
    check('2 interrupted before and after every step: the old state or the new one, whole; the rest is swept after a day, never before', [steps >= 8, outcomes.filter((o) => JSON.stringify(o) !== JSON.stringify([true, 0, 0, true, null, true, 0]))], [true, []]);
  }
  {
    restore(world, one);
    const B = await signedIn('anna-phone', 'anna');
    const theirs = must(await B.M.layer.openLayer(B.ring, world));
    const both = await Promise.all([M.save.commit(layer, two(layer, 'pc')), B.M.save.commit(theirs, two(theirs, 'phone'))]);
    const now = await seen(M, ring, world);
    check('2 two devices at once: one saves, the other is told, one state', [both.map(why).sort(), now.state, now.faults, both.find((r) => !r.ok).message.startsWith('Somebody else')], [['saved', 'stale'], 2, [], true]);
    check('2 … and the refused one left no file', named(M, must(await M.layer.openLayer(ring, world))), 0);
    check('2 … opened again it goes', why(await B.M.save.commit(must(await B.M.layer.openLayer(B.ring, world)), two(must(await B.M.layer.openLayer(B.ring, world)), 'again'))), 'saved');
    restore(world, one);
  }
  {
    service.log.length = 0;
    const same = await M.save.commit(layer, regionChange(M, layer, [1, 2, 3], 'one'));
    check('2 the same content again: no file is written, none is removed', [why(same), service.log.filter((l) => l.startsWith('PUT') || l.includes('remove')).length], ['saved', 0]);
    check('2 all entries go in one request', service.log.filter((l) => l.includes('/entries/save')).length, 1);
    restore(world, one);
    service.lose = (m, p) => p.endsWith('/entries/save');
    const lost = await M.save.commit(layer, two(layer));
    service.lose = null;
    check('2 the last answer is lost, but it was saved: found out', [why(lost), (await seen(M, ring, world)).text[0], lost.layer?.world.data.state], ['saved', 'Light two', 2]);
    restore(world, one);
    let gone = false;
    service.lose = (m, p) => { if (p.endsWith('/entries/save')) { gone = true; restore(world, one); } return gone && !p.includes('/file'); };
    const unsure = await M.save.commit(layer, two(layer));
    service.lose = null;
    check('2 … nobody can say: it says so and removes nothing', [why(unsure), stored(world).files.size >= one.files.size], ['unsure', true]);
    restore(world, one);
    service.off = true;
    const off = await M.save.commit(layer, two(layer));
    service.off = false;
    check('2 without a network nothing is saved', [why(off), stored(world).files.size], ['offline', one.files.size]);
    const reader = { ...layer, writes: false };
    check('2 who only reads cannot save', why(await M.save.commit(reader, two(reader))), 'readOnly');
    check('2 a name without a text is a mistake of the caller, before anything is sent', await M.save.commit(layer, { ...two(layer), files: new Map() }).then(() => 'went', (e) => /no text/.test(e.message)), true);
  }

  /* ══ 3. Taking back ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    restore(world, one);
    let l = must(await M.layer.openLayer(ring, world));
    const before = await seen(M, ring, world);
    /* The second save adds a region, the third removes it again. */
    const extra = randomUUID();
    const change = two(l);
    l = must(await M.save.commit(l, { ...change, write: [...change.write, { kind: 'orbis-region', id: extra, data: { v: 1, over: { region: `${randomUUID()}:4` }, towers: 0, packs: [], uses: [] } }] }));
    l = must(await M.save.commit(l, { ...regionChange(M, l, [1, 2], 'three'), remove: [extra] }));
    check('3 three saves', [l.world.data.state, l.imports.length, l.regions.size], [3, 3, 1]);
    l = must(await M.save.takeBack(l));
    let now = await seen(M, ring, world);
    check('3 the last one taken back: content and removed entries are there again, the state counts on', [now.state, now.text.length, now.text[0], now.next, now.inner, l.regions.size, now.faults], [4, 4, 'Light two', 5, 40, 2, []]);
    l = must(await M.save.takeBack(l));
    now = await seen(M, ring, world);
    check('3 the one before too; numbers given out stay given out', [now.state, now.text, now.titles, now.next, now.inner, l.regions.size, now.faults], [5, before.text, before.titles, 5, 40, 1, []]);
    check('3 no file is left that nobody names', named(M, l), 0);
    l = must(await M.save.takeBack(l));
    check('3 back to the empty world, the counters stay; then there is nothing more', [l.world.data.next, l.regions.size, l.chunks.size, stored(world).files.size, why(await M.save.takeBack(l))], [{ tower: 5, region: 2, inner: 40 }, 0, 0, 0, 'nothingToTakeBack']);

    restore(world, one);
    l = must(await M.layer.openLayer(ring, world));
    const B = await signedIn('anna-tablet', 'anna');
    const theirs = must(await B.M.layer.openLayer(B.ring, world));
    must(await B.M.save.commit(theirs, two(theirs)));
    check('3 something newer from another device: refused', [why(await M.save.takeBack(l)), (await seen(M, ring, world)).state], ['stale', 2]);
    l = must(await M.layer.openLayer(ring, world));
    for (let i = 0; i < 4; i += 1) l = must(await M.save.commit(l, regionChange(M, l, [1, 2], `x${i}`)));
    check('3 three are kept, not more', [l.imports.length, named(M, l)], [3, 0]);
    const alone = { ...l, imports: l.imports.slice(1) };
    check('3 something newer lies on it here: refused', why(await M.save.takeBack(alone)), 'newerOnTop');
  }
  {
    /* An import whose state of before does not fit into an entry. */
    restore(world, one);
    let l = must(await M.layer.openLayer(ring, world));
    const big = randomUUID(), noise = Array.from({ length: 6000 }, () => randomUUID());
    l = must(await M.save.commit(l, { what: 'big', write: [{ kind: 'orbis-region', id: big, data: { v: 1, over: { region: `${big}:1` }, towers: 0, packs: [], uses: noise } }] }));
    l = must(await M.save.commit(l, { what: 'smaller', write: [{ kind: 'orbis-region', id: big, data: { v: 1, over: { region: `${big}:1` }, towers: 0, packs: [], uses: [] } }] }));
    check('3 a large state of before lies in a file', [l.imports[0].data.rest !== undefined, l.imports[0].data.before.length], [true, 0]);
    l = must(await M.save.takeBack(must(await M.layer.openLayer(ring, world))));
    check('3 … and comes back from it', [l.regions.get(`${big}:1`).data.uses.length, named(M, l)], [6000, 0]);
    /* What a picture needs: named only inside a pack, older than a day. */
    restore(world, one);
    const picture = randomUUID(), orphan = randomUUID();
    l = must(await M.layer.openLayer(ring, world));
    const pack = first.files.get('pack').replaceAll('"img"', `"${picture}"`);
    for (const id of [picture, orphan]) stored(world).files.set(id, { bytes: new Uint8Array(9), epoch: 1, at: service.now() });
    l = must(await M.save.commit(l, { ...regionChange(M, l, [1, 2, 3], 'one'), files: new Map([...first.files, ['pack', pack]]) }));
    service.clock += DAY + 1000;
    service.refuse = (m, p) => p.includes('/file/') && m === 'GET';
    const blind = await (await tab('blind')).save.sweep(l);
    service.refuse = null;
    const swept = await M.save.sweep(l);
    check('3 sweeping: a picture named in a slide stays; what cannot be read stops it', [blind.removed, blind.held !== null, swept, stored(world).files.has(picture), stored(world).files.has(orphan)], [0, true, { removed: 1, held: null }, true, false]);
    restore(world, one);
  }

  /* ══ 4. A stack of three layers ═══════════════════════════════════════════════════════════════════════════════════════ */
  /* The last base is public and Ben's; the middle one is shared with Anna; the top one is Anna's own. */
  const ground = newArea({ read: ['ben'], write: ['ben'], open: true, keys: new Map([[1, new Uint8Array(32).fill(41)], [2, new Uint8Array(32).fill(42)]]) });
  const shared = newArea({ read: ['ben', 'anna'], write: ['ben'], links: ['L'], seats: ['S'] });
  const B = await signedIn('ben-pc', 'ben');
  const make = async (P, area, over = {}) => {
    const id = await P.M.layer.createLayer(P.ring, area, { ...NEW, ...over });
    const l = must(await P.M.layer.openLayer(P.ring, id));
    return must(await P.M.save.commit(l, regionChange(P.M, l, [1, 2], over.handle)));
  };
  const low = await make(B, ground, { handle: 'low' });
  const mid = await make(B, shared, { handle: 'mid', base: { library: low.library, state: 1 } });
  service.as = 'anna';
  let top = await make(A, HOME.anna, { handle: 'top', base: { library: mid.library, state: 1 } });
  /* The top adds something to a region of the ground. */
  top = must(await M.save.commit(top, { what: 'over', files: new Map([['p', packText(low.library, [1], 'over')]]), write: [{ kind: 'orbis-region', data: { v: 1, over: { region: `${low.library}:1` }, towers: 0, packs: [{ ...M.save.newFile('p'), towers: [`${low.library}:1`] }], uses: [] } }] }));
  const { stack } = await M.stack.openStack(ring, top.library);
  check('4 three layers, the last base first, each by its own way', [stack.layers.map((l) => l.world.data.handle), stack.layers.map((l) => l.access.door), stack.layers.map((l) => l.writes), stack.cut, stack.faults], [['low', 'mid', 'top'], ['visitor', 'member', 'member'], [false, false, true], null, []]);
  {
    const contents = new M.stack.Contents(stack);
    service.log.length = 0;
    globalThis.__disks.get('anna-pc').forEach((_, k, d) => { if (k.startsWith('files|')) d.delete(k); });
    const [a, b] = await Promise.all([contents.packs(`${low.library}:1`), contents.packs(`${low.library}:1`)]);
    check('4 a region: what every layer says of it, the base first; asked for once', [a.parts.map((p) => [p.layer === low.library, p.value.towers[0].slides[0].text.en]), b.parts.length, service.log.filter((l) => l.includes('/file')).length], [[[true, 'Light low'], [false, 'Light over']], 2, 2]);
    check('4 only the packs of one tower', [(await contents.tower(`${low.library}:1`, `${low.library}:2`)).parts.length, (await contents.reach(`${low.library}:1`)).parts.length], [1, 1]);
    const small = new M.stack.Contents(stack, contents.size - 10);
    await small.packs(`${low.library}:1`); await small.packs(`${mid.library}:1`);
    const lowRef = stack.layers[0].regions.get(`${low.library}:1`).data.packs[0], midRef = stack.layers[1].regions.get(`${mid.library}:1`).data.packs[0];
    const tiny = new M.stack.Contents(stack, 2500);
    await tiny.packs(`${mid.library}:1`); await tiny.packs(`${low.library}:1`);
    check('4 beyond the memory the least recently used goes, and it can be loaded again', [tiny.size <= 2500 || !tiny.has(midRef), tiny.has(midRef), (await tiny.packs(`${mid.library}:1`)).parts.length, small.size > 0, lowRef !== undefined], [true, false, 1, true, true]);
  }
  {
    service.areas.get(shared).read = ['ben'];
    const X = await tab('x');
    const cut = (await X.stack.openStack(ringOf(X, 'anna'), top.library)).stack;
    check('4 a base that is closed to me: named, the top is there', [cut.layers.map((l) => l.world.data.handle), cut.cut?.code, cut.cut?.library === mid.library], [['top'], 'noAccess', true]);
    service.areas.get(shared).read = ['ben', 'anna'];
    service.as = 'ben';
    const s = snapshot(low.library);
    const l = must(await B.M.layer.openLayer(B.ring, low.library));
    must(await B.M.save.commit(l, { what: 'circle', write: [{ kind: 'orbis-world', data: { ...l.world.data, base: { library: mid.library, state: 1 } } }] }));
    check('4 a circle of bases is a fault, not an endless way', (await B.M.stack.openStack(B.ring, mid.library)).stack.cut?.code, 'baseCircle');
    restore(low.library, s);
    let chain = low.library;
    for (let i = 0; i < 21; i += 1) chain = await B.M.layer.createLayer(B.ring, HOME.ben, { ...NEW, handle: `c${i}`, base: { library: chain, state: 1 } });
    const deep = (await B.M.stack.openStack(B.ring, chain)).stack;
    check('4 twenty layers, not more', [deep.layers.length, deep.cut?.code], [20, 'baseTooDeep']);
    service.as = 'anna';
  }

  /* ══ 5. Without an account ════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    service.as = null;
    const V = await tab('visitor');
    const asked = service.log.length;
    const l = must(await V.layer.openLayer(null, low.library));
    const c = new V.stack.Contents(await V.stack.stackOn(null, l));
    check('5 a visitor reads the public layer with its content', [l.access.door, l.writes, l.name, l.regions.size, l.skeleton.get(`${low.library}:1`).length, (await c.packs(`${low.library}:1`)).parts.length, l.faults], ['visitor', false, 'Optyka', 1, 2, 1, []]);
    check('5 … and never an import', [l.imports.length, [...l.raw.values()].some((e) => e.kind === 'orbis-import'), service.log.slice(asked).filter((x) => x.includes('/library/') && !x.includes(' /library/')).length], [0, false, 0]);
    check('5 what is not public is closed', [(await V.layer.openLayer(null, mid.library)).fault?.code, (await V.layer.openLayer(null, top.library)).fault?.code], ['noAccess', 'noAccess']);

    globalThis.__held.links = [{ token: 'L', aim: null, at: 1 }];
    globalThis.__held.linkKeys = new Map([[`${shared}:1`, service.areas.get(shared).keys.get(1)]]);
    const K = await tab('link');
    const byLink = (await K.stack.openStack(null, mid.library)).stack;
    check('5 a link reads what its role reads, and the public base below', [byLink?.layers.map((x) => x.access.door), byLink?.layers.map((x) => x.writes), byLink?.faults, (await new K.stack.Contents(byLink).packs(`${mid.library}:1`)).parts.length], [['visitor', 'link'], [false, false], [], 1]);
    globalThis.__held.links = [];
    globalThis.__held.linkKeys = new Map();

    globalThis.__held.seats = ['S'];
    globalThis.__held.seatKeys = new Map([[shared, service.areas.get(shared).keys]]);
    const S = await tab('seat');
    const bySeat = (await S.stack.openStack(null, mid.library)).stack;
    check('5 a seat of a form too', [bySeat?.layers.map((x) => x.access.door), (await new S.stack.Contents(bySeat).packs(`${mid.library}:1`)).parts.length], [['visitor', 'seat'], 1]);
    globalThis.__held.seats = [];
    service.as = 'anna';
  }

  /* ══ 6. The learner ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
  const pair = await T.newWrapPair();
  const holder = { kind: 'role', roleId: 'person-anna', wrapPublicKey: pair.publicKey, wrapPrivate: async () => pair.privateKey };
  const layers = [low.library, mid.library, top.library];
  const unwrap = (b) => T.unwrapKey(pair.privateKey, T.aad('cogita', 'learn_key', `${b.batchId}.holder`, T.Field.LearnKey, 1), T.fromBase64Url(b.keyForHolder));
  const cogitaBatch = async (library) => ({ ...await T.sealBatch(library, holder, { areaId: HOME.anna, intake: null }, { v: 1, kind: 'answers', answers: [{ id: 'cogita', key: 'k', question: `${library}:1?1`, at, right: 1, correctness: 1, place: { way: 'path' } }] }), at: service.now(), holderSeatId: null });
  const at = Date.now();
  const say = (library, tower, over = {}) => ({ question: `${library}:${tower}?1`, at, right: 1, place: { way: 'path', at: `${library}:${tower}` }, ...over });
  const open = async (P, w = top.library, all = layers, h = holder) => { const l = new P.learner.OrbisLearner(w, all, h); await l.load(); await l.flush(); return l; };
  const pc = await open(M);
  {
    pc.answer(say(low.library, 1));
    pc.answer(say(top.library, 1, { right: 0, key: 'wrong' }));
    /* A question of the top layer in a tower of the ground. */
    pc.answer({ ...say(low.library, 1), question: `${low.library}:1?${top.library}:7` });
    pc.win({ tower: `${low.library}:1`, at, level: 2, by: 'arena', holds: at + DAY });
    check('6 an answer counts at once, before anything is sent', [pc.answers.size, pc.wins.size, service.batches.length], [3, 1, 0]);
    await pc.flush();
    const bodies = await Promise.all(service.batches.map(async (b) => { const k = JSON.parse(await T.openText(await unwrap(b), T.aad('cogita', 'learn_batch', b.batchId, T.Field.LearnBatch, 1), T.fromBase64Url(b.sealed)).catch(() => '{}')); return [b.libraryId === low.library ? 'low' : b.libraryId === top.library ? 'top' : '?', b.kind, k.orbis, k.answers?.length, k.wins?.length]; }));
    check('6 base answers under the base, wins under the opened world', bodies.sort(), [['low', 'answers', 1, 1, 0], ['top', 'answers', 1, 2, 1]]);
    check('6 always my own area, and no key for anybody else', service.batches.map((b) => [b.areaId === HOME.anna, 'keyForArea' in b, 'areaEpoch' in b, b.holderRoleId]), [[true, false, false, 'person-anna'], [true, false, false, 'person-anna']]);
  }
  {
    const P2 = await signedIn('anna-phone2', 'anna');
    const phone = await open(P2.M);
    check('6 another device has them all', [phone.answers.size, phone.wins.size, phone.mark === pc.mark, phone.whole], [3, 1, true, true]);
    phone.answer(say(mid.library, 2)); pc.answer(say(mid.library, 1));
    await phone.flush(); await pc.flush(); await phone.load(); await pc.load();
    check('6 both learn: the union, the same mark', [phone.answers.size, pc.answers.size, phone.mark === pc.mark], [5, 5, true]);
    service.off = true;
    pc.answer(say(top.library, 2)); await pc.flush();
    check('6 without a network it waits on this device, sealed', [pc.waiting, pc.problem, [...globalThis.__disks.get('anna-pc').entries()].filter(([k]) => k.startsWith('outbox|')).every(([, v]) => !JSON.stringify(v).includes('?1'))], [1, null, true]);
    const P3 = { M: await tab('anna-pc') };
    const reopened = new P3.M.learner.OrbisLearner(top.library, layers, holder);
    await reopened.load();
    check('6 … and is there after closing the tab, still without a network', [[...reopened.answers.values()].some((a) => a.question === `${top.library}:2?1`), reopened.whole], [true, false]);
    service.off = false;
    await P3.M.learner.flushWaitingOrbis();
    await pc.flush(); await phone.load();
    check('6 … later it goes, also with no world open', [pc.waiting, phone.answers.size], [0, 6]);
    const count = service.batches.length;
    for (let i = 0; i < 20; i += 1) pc.answer(say(top.library, 1, { at: at + i }));
    for (let i = 0; i < 100 && service.batches.length === count; i += 1) await pause(10);
    check('6 twenty answers go by themselves', service.batches.length - count, 1);
    await pause();

    /* The copy on the device: the base's own wins are not lost by opening a world above it. */
    const lowWorld = await open(P2.M, low.library, [low.library]);
    lowWorld.win({ tower: `${low.library}:2`, at, level: 1, by: 'moment', holds: at }); await lowWorld.flush();
    const Q = await signedIn('anna-new', 'anna');
    const above = await open(Q.M); await pause();
    const below = await open(Q.M, low.library, [low.library]);
    check('6 wins of a world above are not those of its base, and the other way round', [above.wins.size, below.wins.size, [...below.wins.values()][0]?.tower === `${low.library}:2`], [1, 1, true]);
    service.log.length = 0;
    const from = new Q.M.learner.OrbisLearner(top.library, layers, holder); await from.load();
    check('6 the next opening has everything from this device', [from.answers.size, from.mark === above.mark], [above.answers.size, true]);
  }
  {
    /* Ben learns in Anna's public … here: somebody who is no member of the public ground. */
    service.areas.get(ground).read = [];
    const before = service.batches.length;
    const p = await open(M, low.library, [low.library]);
    p.answer(say(low.library, 2)); await p.flush();
    check('6 a public base, not a member: into my own area, nothing for its owner', [service.batches.length - before, service.batches.at(-1).areaId === HOME.anna, 'keyForArea' in service.batches.at(-1), p.problem], [1, true, false, null]);
    service.areas.get(ground).read = ['ben'];
    /* One batch the service refuses does not hold up the others. */
    service.areas.get(shared).read = ['ben'];
    pc.answer(say(mid.library, 1)); pc.answer(say(top.library, 1)); await pc.flush();
    check('6 a refused batch waits and is named, the others go', [pc.waiting, typeof pc.problem], [1, 'string']);
    service.areas.get(shared).read = ['ben', 'anna'];
    await pc.flush();
    check('6 … and goes when it may', [pc.waiting, pc.problem], [0, null]);
    service.as = 'homeless';
    const lonely = new (await tab('homeless')).learner.OrbisLearner(low.library, [low.library], { ...holder, roleId: 'person-homeless' });
    lonely.answer(say(low.library, 1)); await lonely.flush();
    check('6 without an area of my own nothing goes anywhere', [lonely.answers.size, typeof lonely.problem, service.batches.some((b) => b.holderRoleId === 'person-homeless')], [1, 'string', false]);
    service.as = 'anna';
  }
  {
    /* Cogita beside it. */
    const C = await tab('cogita');
    service.batches.push(...service.batches.filter((b) => b.libraryId === low.library).slice(0, 1).map((b) => ({ ...b })));
    const l = new C.Learner(low.library, holder, { areaId: HOME.anna, intake: null });
    await l.load();
    check('6 Cogita reads none of it', [l.progress?.answers?.size ?? l.current?.answers?.size ?? 0], [0]);
    service.batches.push(await cogitaBatch(low.library));
    const o = await open(C, low.library, [low.library]);
    check('6 … and Orbis none of Cogita’s', [...o.answers.values()].some((a) => a.id === 'cogita'), false);
  }
  {
    service.as = null;
    const F = await tab('free');
    const here = { kind: 'local', id: 'browser' };
    const free = await open(F, low.library, [low.library], here);
    for (let i = 0; i < 6; i += 1) free.answer(say(low.library, 1, { at: at + i, right: 0, key: 'ż'.repeat(4000) }));
    free.win({ tower: `${low.library}:1`, at, level: 1, by: 'moment', holds: at });
    await free.flush();
    const again = await open(F, low.library, [low.library], here);
    check('6 without an account it stays in this browser', [again.answers.size, again.wins.size, (await F.learner.learnedHere()).map((x) => [x.library === low.library, x.answers, x.wins])], [6, 1, [[true, 6, 1]]]);
    const many = Array.from({ length: 12000 }, (_, i) => ({ id: randomUUID(), ...say(low.library, 1, { at: at + i }) }));
    const cut = F.learner.bodies(many, []);
    check('6 batches stay below 400 KiB', [cut.length > 1, cut.every((b) => new TextEncoder().encode(JSON.stringify(b)).length < 400 * 1024), cut.reduce((s, b) => s + b.answers.length, 0)], [true, true, 12000]);
    service.as = 'anna';
    const before = service.batches.length;
    const took = await F.learner.adoptHere(holder);
    check('6 taken along after signing in, once', [took, service.batches.length - before, (await F.learner.learnedHere()).length, await F.learner.adoptHere(holder)], [7, 1, 0, 0]);
    const p = await open(await tab('after'), low.library, [low.library]);
    check('6 … and there on every device', [...free.answers.keys()].every((id) => p.answers.has(id)), true);
  }

  /* ══ 7. What was computed ═════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    /* Dates without any order, to the second: the worst case for the size. */
    let seed = 7;
    const spread = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return at + Math.floor((seed / 2 ** 32) * 400 * 86_400) * 1000; };
    const towers = new Map(Array.from({ length: 100_000 }, (_, i) => [`${i % 5 === 0 ? low.library : top.library}:${i + 1}`, { level: (i % 5) - 1, repeat: i % 7 === 0 ? null : spread(i), warn: spread(i + 1), fall: i % 3 === 0 ? null : spread(i + 2) }]).sort((a, b) => (a[0].slice(0, 36) < b[0].slice(0, 36) ? -1 : a[0].slice(0, 36) > b[0].slice(0, 36) ? 1 : 0)));
    const curve = (i) => ({ height: 1 / (i + 1), scale: 12345.678 * i, start: at - i });
    const groups = new Map(Array.from({ length: 300 }, (_, i) => [`${top.library}:${i}#1`, { own: curve(i), quick: curve(i + 1), slow: curve(i + 2), due: null, warn: at + 0.5, gone: at + i }]));
    const questions = new Map([[`${top.library}:1?1`, { direct: [`${top.library}:1#1`], mistakes: [], reach: [{ group: `${top.library}:2#1`, share: 0.5 }] }]]);
    const c = { stand: M.kept.stand(stack.layers), mark: pc.mark, at, towers, groups, questions };
    const t0 = Date.now();
    const packed = await M.kept.pack(c);
    const back = await M.kept.unpack(packed);
    const plain = (x) => [...x.towers].map(([id, s]) => [id, s.level, ...[s.repeat, s.warn, s.fall].map((d) => (d === null ? null : Math.floor(d / 1000)))]);
    check('7 100,000 towers go in and come out', [back.towers.size, JSON.stringify(plain(back)) === JSON.stringify(plain(c)), JSON.stringify([...back.groups]) === JSON.stringify([...groups]), JSON.stringify([...back.questions]) === JSON.stringify([...questions])], [100_000, true, true, true]);
    console.log(`     ${(packed.length / 1e6).toFixed(2)} MB, ${Date.now() - t0} ms there and back`);
    check('7 … in about 1.2 MB', packed.length < 1.35e6, true);
    const who = M.holderKey(holder);
    await M.kept.keepComputed(top.library, who, c); await pause(50);
    const had = await M.kept.keptComputed(top.library, who, c.stand);
    check('7 kept for this learner, world and state only', [had?.towers.size, had?.mark === pc.mark, await M.kept.keptComputed(top.library, who, 'later'), await M.kept.keptComputed(top.library, 'r:other', c.stand)], [100_000, true, null, null]);
    check('7 damaged or of another version: computed anew', [await M.kept.unpack(packed.slice(0, 5000)), await M.kept.unpack(new Uint8Array([1, 2]))], [null, null]);
    check('7 without an account: kept beside the answers of this device, for this learner only; a person signed out keeps nothing', await (async () => {
      const N = await tab('nobody');
      for (const who of ['l:x', 'r:y']) await N.kept.keepComputed(top.library, who, c);
      return Promise.all(['l:x', 'l:z', 'r:y'].map(async (who) => (await N.kept.keptComputed(top.library, who, c.stand))?.towers.size ?? null));
    })(), [100_000, null, null]);
  }

  /* ══ 8. Offline and older services ════════════════════════════════════════════════════════════════════════════════════ */
  {
    await pause(50);
    service.off = true;
    const offM = await M.stack.openStack(ring, top.library);
    check('8 a world that was open here opens without a network, and cannot be saved', [offM.stack?.layers.map((l) => [l.offline, l.writes, l.regions.size]), why(await M.save.commit(offM.stack.top, { what: 'x', write: [] }))], [[[true, false, 1], [true, false, 1], [true, false, 2]], 'offline']);
    check('8 a device that never had it says so', (await (await tab('empty')).layer.openLayer(null, low.library)).fault?.code, 'offline');
    service.off = false;
    service.log.length = 0;
    await M.layer.openLayer(ring, top.library);
    check('8 with the copy only the news is asked for', service.log.filter((l) => l.includes('/entries')).length, 1);

    service.age = 'old';
    const Old = await tab('old');
    check('8 an older service: what is missing, in words', [await Old.features.orbisFeatures(), Old.features.missingText('serviceTooOld').includes('older')], [{ orbis: false, why: 'serviceTooOld' }, true]);
    let l = must(await Old.layer.openLayer(ringOf(Old, 'anna'), world));
    l = must(await Old.save.commit(l, regionChange(Old, l, [1], 'old')));
    const a = regionChange(Old, l, [1], 'old2');
    for (let i = 0; i < 4; i += 1) l = must(await Old.save.commit(l, regionChange(Old, l, [1], `old${i}`)));
    check('8 without the removal of many at once: one by one', [named(Old, l), service.log.filter((x) => x.startsWith('DELETE')).length > 0, a.what], [0, true, 'import old2']);
    service.age = 'before';
    check('8 a service before the migration', await (await tab('before')).features.orbisFeatures(), { orbis: false, why: 'migrationMissing' });
    check('8 … makes no layer, and leaves nothing', [await Old.layer.createLayer(ringOf(Old, 'anna'), HOME.anna, NEW).then(() => 'made', (e) => e.verdict), [...service.libraries.values()].filter((x) => x.entries.size === 0).length], ['migration', 0]);
    service.age = 'new';
    service.off = true;
    check('8 no network is not an old service', await (await tab('noNet')).features.orbisFeatures(), { orbis: false, why: 'offline' });
    service.off = false;
    service.refuse = (m, p) => p.endsWith('/entries/save');
    check('8 the world entry refused: the empty collection goes again', [await M.layer.createLayer(ring, HOME.anna, NEW).then(() => 'made', () => 'refused'), [...service.libraries.values()].filter((x) => x.entries.size === 0).length], ['refused', 0]);
    service.refuse = null;
  }
} finally {
  await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
}

console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
