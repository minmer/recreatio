/**
 * 2026-12-26 — THE PICTURE OF A LEARNER'S TOWERS, PROOFS ACROSS WORLDS, AND THE QUIET RUN (documentation/COGITA-WORLDS.md, 4c), without a
 * browser, against a service rebuilt here (like `Cogita.cs`: of `position`, `values`, `suspend` only the youngest batch per holder, base and
 * AREA; `kinds=` as in the new service, or ignored as in the old one). A „device" is a store and an instance of the modules of its own.
 *   1. sealing: only the holder opens a picture — not the area (its key opens the batch around it), not another holder, not under another
 *      base; padded; a seat (P-256); without an account it stays in this browser and never goes out;
 *   2. places: pictures and places merge, an old client passes the picture on, a full batch leaves the picture out and never a place;
 *   3. a win in A opens the tower in B (this tab, another device, reload); the exact time; fallen by time without computing or asking;
 *   4. proofs: an answer in physics wins a tower in mathematics with only mathematics loaded; what does not count; a chain; an author
 *      changes "covers"; the lists stay short; incremental = built anew;
 *   5. what cannot be read: nothing happens; a circle holds nobody; a tower that moved to another world;
 *   6. the run: opens only what needs it, one world after the other, writes only pictures and only into the own area; interrupted; two
 *      devices; no network; when it is due.
 *
 *   node scripts/app-worlds-pictures-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { madeUpAnswers, madeUpGroup } from './lib/madeUpWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-worlds-pictures-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
const API = 'http://pictures.test';

/* -- Devices -------------------------------------------------------------------------------------------------------------------------- */

let disk = null;
const newDisk = () => ({ local: new Map(), idb: new Map() });
globalThis.localStorage = {
  getItem: (k) => disk.local.get(k) ?? null, setItem: (k, v) => { disk.local.set(k, String(v)); }, removeItem: (k) => { disk.local.delete(k); },
  key: (i) => [...disk.local.keys()][i] ?? null, get length() { return disk.local.size; }, clear: () => disk.local.clear()
};
globalThis.BroadcastChannel = undefined;
const use = (d) => { disk = d; globalThis.__idb = d.idb; };

const stub = join(workspace, 'idb.ts').replace(/\\/g, '/');
await writeFile(stub, `
export const STORES = ['library', 'outbox', 'progress', 'offline'] as const;
export const COPY_STORES = ['copies', 'copyIndex', 'files'] as const;
export type StoreName = string;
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
/* The keys of an area come from the account's ring; here one key opens every made-up area. */
const chat = join(workspace, 'chat.ts').replace(/\\/g, '/');
await writeFile(chat, `
export * from '${app}chat/chat.ts';
const keys = async (_ring: unknown, _area: string): Promise<Map<number, Uint8Array>> => new Map([[1, (globalThis as unknown as { __areaKey: Uint8Array }).__areaKey]]);
export const areaKeys = keys;
export const areaKeysFor = keys;
`);
globalThis.__areaKey = crypto.getRandomValues(new Uint8Array(32));

await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/worlds/picture';
export * from '${app}cogita/worlds/proofs';
export * from '${app}cogita/worlds/beside';
export * from '${app}cogita/worlds/pictureKeeper';
export * from '${app}cogita/worlds/run';
export { HEIGHT_KIND, IN_MAX, IN_PER_QUESTION, PICTURE_FLOW } from '${app}cogita/worlds/types';
export { baseWorldOf } from '${app}cogita/worlds/heightMap';
export { longId, shortId, towerIn } from '${app}cogita/worlds/heightRead';
export { allNears, basesOf, forgetNear, nearOf } from '${app}cogita/worlds/near';
export { rebuildIndex } from '${app}cogita/worldIndexKeeper';
export { openAside, openWorld, releaseWorld } from '${app}cogita/worlds';
export { memoryBase } from '${app}cogita/memoryBase';
export { applyImport, planImport } from '${app}cogita/json';
export { loadedStores, setLibraryCache } from '${app}library/libraryStore';
export { sealEntry } from '${app}library/library';
export { Learner, absorb, answeredThere, EMPTY_PROGRESS, keepPictureIn, mergePosition, newerThere, openForArea, openForHolder, openOwn, pending, placesToSend, readOwn, sealBatch, sealForHolder } from '${app}cogita/learn';
export { learnerFlows } from '${app}cogita/flowFacts';
export { leftSomething } from '${app}cogita/worldmap/regions/tourArrow';
export { learnerModel } from '${app}cogita/worldmap/learnerTowers';
export { applyProven, attackableIn, buildModel, hasTower, MEASURE_SINCE_KEY, needsMet } from '${app}cogita/worldmap/model';
export { linesOf } from '${app}cogita/worldmap/wmLines';
export { effectiveWorldFor } from '${app}cogita/worldmap/wmReview';
export { aad, Field, newSeatPairs, newWrapPair, seal, toBase64Url } from '${app}core/crypto';
export { signInWithKey } from '${app}core/session';
export { openCopies } from '${app}core/copies';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) },
  plugins: [{
    name: 'stubs', setup(b) {
      b.onResolve({ filter: /[\\/]idb$/ }, () => ({ path: stub }));
      b.onResolve({ filter: /chat[\\/]chat$/ }, (a) => (/[\\/]library[\\/]/.test(a.importer) ? { path: chat } : undefined));
    }
  }]
});

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const sorted = (list) => [...list].sort();
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const DAY = 86_400_000;

/* The clock of everybody: days pass when the check says so. */
const realNow = Date.now.bind(Date);
let shift = 0;
Date.now = () => realNow() + shift;

/* -- The service ------------------------------------------------------------------------------------------------------------------------- */

const LATEST = new Set(['position', 'values', 'suspend']);
const OWN = '00000000-0000-7000-8000-0000000000a1', CLASS = '00000000-0000-7000-8000-0000000000a2', HOME = '00000000-0000-7000-8000-0000000000a3';
const service = { off: false, signedOut: false, oldKinds: false, rows: [], entries: new Map(), readable: [], open: new Set(), log: [], /* another person of the same account: the service gives the batches of both */ also: null, accounts: new Map(), hulls: new Map(), intake: null, last: 0 };
const stamp = () => { service.last = Math.max(service.last + 1, Date.now()); return new Date(service.last).toISOString(); };
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  assert.equal(url.origin, API, `refused: ${url.href}`);
  const method = init.method ?? 'GET', path = url.pathname, q = url.searchParams;
  service.log.push({ method, path, kinds: q.get('kinds'), since: q.get('since'), library: q.get('libraryId') ?? /library\/([^/]+)/.exec(path)?.[1] });
  if (service.off) throw new TypeError('offline');
  if (service.signedOut && path.startsWith('/workspace/')) return json({ error: 'signed out' }, 401);
  if (path === '/auth/login') return json(service.accounts.get(JSON.parse(init.body).loginId));
  if (path === '/workspace/key') {
    if (method === 'POST') { const b = JSON.parse(init.body); service.hulls.set(b.deviceId, b.sealed); return json({ ok: true }); }
    const sealed = service.hulls.get(q.get('device'));
    return sealed === undefined ? json({ error: 'none' }, 404) : json({ sealed });
  }
  if (path === '/workspace/areas') return json({ areas: [{ areaId: OWN, personal: true }, { areaId: CLASS }] });
  if (path.startsWith('/intake/')) return json({ publicKey: service.intake });
  if (path === '/workspace/learn/features') return json({ run: true });
  if (path === '/workspace/learn/due') return json({ ok: true });
  if (path === '/workspace/libraries') {
    return json({ libraries: service.readable.map((id) => ({ libraryId: id, areaId: HOME, epoch: 1, nameSealed: '', createdAt: '', updatedAt: '', entries: 1, published: 0, writes: false, kind: 'knowledge', areaPublic: service.open.has(id), areaRuleAt: '2026-01-01' })) });
  }
  /* The way without an account: what is open to everybody. */
  const free = /^\/library\/([^/]+)\/open$/.exec(path)?.[1];
  if (free !== undefined) {
    if (!service.open.has(free)) return json({ error: 'none' }, 404);
    const kinds = q.get('kinds')?.split(',');
    return json({ libraryId: free, areaId: HOME, nameSealed: '', nameEpoch: 1, now: new Date(Date.now()).toISOString(), entries: service.entries.get(free).filter((r) => kinds === undefined || kinds.includes(r.kind)).map(({ name: _n, saved: _s, ...r }) => r) });
  }
  if (path === `/area/${HOME}/key`) return service.open.size > 0 ? json({ areaId: HOME, epoch: 1, key: maker.toBase64Url(globalThis.__areaKey) }) : json({ error: 'none' }, 404);
  const lib = /^\/workspace\/library\/([^/]+)\/entries$/.exec(path)?.[1];
  if (lib !== undefined) {
    if (!service.readable.includes(lib)) return json({ error: 'none' }, 404);
    const kinds = q.get('kinds')?.split(','), ids = q.get('ids')?.split(','), since = q.get('since');
    return json({ now: new Date(Date.now()).toISOString(), entries: service.entries.get(lib).filter((r) => (kinds === undefined || kinds.includes(r.kind)) && (ids === undefined || ids.includes(r.entryId)) && (since === null || r.saved >= since)).map(({ name: _n, saved: _s, ...r }) => r) });
  }
  if (path === '/workspace/learn/batches' && method === 'POST') {
    const { batches } = JSON.parse(init.body);
    for (const b of batches) {
      if (service.rows.some((r) => r.batchId === b.batchId)) continue;
      if (LATEST.has(b.kind)) service.rows = service.rows.filter((r) => !(r.holderRoleId === b.holderRoleId && r.libraryId === b.libraryId && r.areaId === b.areaId && r.kind === b.kind));
      service.rows.push({ ...b, createdAt: stamp() });
    }
    return json({ stored: batches.map((b) => b.batchId) });
  }
  if (path === '/workspace/learn/batches') {
    const kinds = service.oldKinds ? undefined : q.get('kinds')?.split(','), since = q.get('since');
    const rows = service.rows.filter((r) => r.libraryId === q.get('libraryId') && (r.holderRoleId === service.who || r.holderRoleId === service.also) && (kinds === undefined || kinds.includes(r.kind)) && (since === null || Date.parse(r.createdAt) >= Date.parse(since) - 2000));
    return json({ now: stamp(), forArea: false, more: false, next: null, batches: rows.map((r) => ({ batchId: r.batchId, libraryId: r.libraryId, areaId: r.areaId, holderRoleId: r.holderRoleId, holderSeatId: null, kind: r.kind, sealed: r.sealed, key: r.keyForHolder, createdAt: r.createdAt, areaEpoch: null })) });
  }
  return json({ error: `unexpected ${method} ${path}` }, 404);
};
const since = (n) => service.log.slice(n);
/** Was this base read as a whole (not only the four small kinds)? */
const wholeReads = (from, id) => since(from).filter((l) => l.library === id && l.path.endsWith('/entries') && l.kinds === null).length;

/* -- Made-up worlds ------------------------------------------------------------------------------------------------------------------------- */

const [P, M, C, X] = [1, 2, 3, 4].map((n) => `00000000-0000-7000-8000-00000000000${n}`);
const GROUP = { id: '00000000-0000-7000-9000-000000000001', name: 'All', at: '2026-12-26T00:00:00.000Z' };
/** `towers`: name → { needs, q: { question → covers } }. */
const worldDoc = (p, towers, { worlds = [], groups = [GROUP], episodes = [], ...settings } = {}) => ({
  format: 'recreatio.cogita.course', version: 1, name: p,
  settings: { handle: p, worlds: worlds.map(([id, handle]) => ({ id, handle, name: handle })), groups, ...settings },
  kinds: [{ ref: `@${p}/topic`, name: 'Topic', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'needs', label: 'Needs', type: 'ref', to: [`@${p}/topic`], multi: true, prerequisite: 'up' }] }],
  entities: Object.entries(towers).flatMap(([name, { needs = [], q = {} }]) => [
    { ref: `@${p}/${name}`, kinds: [`@${p}/topic`], data: { name: `${p} ${name}`, needs } },
    ...Object.entries(q).map(([id, covers]) => ({ ref: `@${p}/${id}`, kinds: ['question'], data: { form: 'one', prompt: `${id}?`, about: [`@${p}/${name}`], options: ['a', 'b'], correct: [0], ...(covers.length === 0 ? {} : { covers }) } }))
  ]),
  flows: [], views: [{ ref: `@${p}/map`, name: 'Map', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: `@${p}/topic` } }], landscape: { style: 'world' } }],
  ...(episodes.length === 0 ? {} : { episodes })
});
const PHYS = { t1: { q: { q1: [] } }, t2: { needs: ['@phys/t1'], q: { q2: ['@@math:@math/add'] } }, t3: { q: { q3: [] } } };
const MATH = { sums: { q: { add: [] } }, force: { needs: ['@@phys:@phys/t1'], q: { f1: [] } }, free: { q: { fr: [] } } };
const CHEM = { atoms: { q: { at1: ['@@phys:@phys/q2'] } } };

const maker = await import(`${pathToFileURL(join(workspace, 'entry.mjs')).href}?device=maker`);
use(newDisk());
const written = new Map();
/** A base on the service: the author's file, imported by the app, with the height map its keeper writes. `again`: into the same base (ids stay, what changed is younger). */
async function publish(id, doc, { height = true, again = false } = {}) {
  let base = written.get(id);
  if (again) {
    await maker.applyImport(base.writer, maker.planImport(base.writer, doc), () => undefined, [], { get: () => 'ok' });
  } else {
    base = await maker.memoryBase(doc, { libraryId: id, areaId: HOME });
    if ('error' in base) throw new Error(base.error);
    if (id === P || id === M || id === C) written.set(id, base);
  }
  if (height) await maker.rebuildIndex(base.lib.store);
  const saved = new Date(Date.now()).toISOString();
  /* Where parts of a world went and came from is written by the cut (4d); a file only tells it, and an import leaves it out (`worlds/settingsFile.ts`). */
  const { from, movedTo } = doc.settings ?? {};
  const cut = { ...(from === undefined ? {} : { from }), ...(movedTo === undefined ? {} : { movedTo }) };
  const rows = await Promise.all(base.lib.store.all().filter((e) => height || e.kind !== maker.HEIGHT_KIND).map(async (e) => ({
    name: `${e.kind}|${e.data._ref ?? ''}`, saved, entryId: e.id, kind: e.kind, epoch: 1, sealed: await maker.sealEntry(globalThis.__areaKey, { v: 1, id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: e.kind === 'settings' ? { ...e.data, ...cut } : e.data }),
    version: 1, createdAt: e.createdAt, updatedAt: e.updatedAt, deletedAt: null, publishedAt: null, publishedAs: null
  })));
  service.entries.set(id, rows);
}

/* -- People ---------------------------------------------------------------------------------------------------------------------------------- */

const intake = await maker.newWrapPair();
service.intake = maker.toBase64Url(intake.publicKey);
let accounts = 0;
async function person(roleId) {
  accounts += 1;
  const accountId = `0000000${accounts}-0000-4000-8000-000000000001`, key = new Uint8Array(32).fill(accounts), pair = await maker.newWrapPair();
  const who = { accountId, loginId: roleId, keyKeeping: 'kept', masterKeySealed: maker.toBase64Url(await maker.seal(key, maker.aad('kernel', 'account', accountId, maker.Field.AccountMasterKey, 1), new Uint8Array(32).fill(100 + accounts))) };
  service.accounts.set(roleId, who);
  return { roleId, who, key, holder: { kind: 'role', roleId, wrapPublicKey: pair.publicKey, wrapPrivate: async () => pair.privateKey } };
}
let tabs = 0;
/** A tab of this person on this device. */
async function tab(someone, d = newDisk()) {
  use(d);
  service.who = someone.roleId;
  const m = await import(`${pathToFileURL(join(workspace, 'entry.mjs')).href}?device=${(tabs += 1)}`);
  m.setLibraryCache(true);
  await m.signInWithKey(someone.roleId, someone.key);
  assert.equal(await m.openCopies(someone.who), true);
  return { m, d, someone, me: { ring: { of: someone.roleId } }, go() { use(d); service.who = someone.roleId; } };
}
/** One world open on this tab, its learner, and what the map does with both (`useTowerPicture`, without React). */
async function open(t, id, { areaId = OWN, offline = false, holder = t.someone.holder } = {}) {
  t.go();
  const { m } = t;
  const lib = await m.openWorld(t.me, id);
  assert.ok(lib !== null, `${id} opens`);
  service.off = offline;
  /* The world is read; from here on this browser is signed out. */
  service.signedOut = holder.kind === 'local';
  const learner = new m.Learner(id, holder, holder.kind === 'local' ? null : { areaId, intake: intake.publicKey });
  learner.subscribe(() => undefined);
  await learner.load();
  const beside = m.gatherBeside(lib, learner, holder.kind === 'local' ? null : t.me);
  await beside.ready;
  const base = await m.baseWorldOf(lib);
  const keeper = new m.PictureKeeper();
  const idOf = (name) => lib.byImportRef(name, 'entity').id;
  const cardOf = (name) => { const q = idOf(name); return base.cards.find((c) => c.question === q); };
  const at = { world: base.world, lines: m.linesOf(base.world, base.flows) };
  const w = {
    lib, learner, base, idOf, cardOf, beside,
    /** The map as it stands now. */
    async look(now = Date.now()) {
      t.go();
      if ((learner.progress.values[m.MEASURE_SINCE_KEY] ?? 0) === 0) await learner.keepModelValues({ [m.MEASURE_SINCE_KEY]: now });
      const { model, state } = m.learnerModel(lib, at, base.cards, learner, m.effectiveWorldFor(lib, learner), now);
      const picture = await keeper.look({ lib, learner, beside: m.besideOf(learner), world: model, state, part: false, now });
      return { model, state, picture, won: sorted([...state.towers].filter(([, x]) => x.conquered).map(([k]) => lib.entry(k).data._ref)), has: (ref, by) => m.hasTower(state, ref, by), ready: sorted([...state.towers].filter(([k, x]) => !x.conquered && m.needsMet(model, state, k)).map(([k]) => lib.entry(k).data._ref)) };
    },
    async answer(name, right = 1, extras = {}, when = Date.now()) { t.go(); learner.record(cardOf(name), right, extras, when); await learner.flush(); },
    async send() { t.go(); await learner.sendPositions(); },
    close() { beside.stop(); m.releaseWorld(id); }
  };
  return w;
}
const wait = (ms = 30) => new Promise((r) => { setTimeout(r, ms); });
/** The neighbours were asked; the map asks for the pictures it needs, they come, and it looks again. */
const settle = async (t, w) => {
  t.go();
  await w.beside.refresh();
  let map = await w.look();
  /* Until none is on its way (at most a minute), not for a fixed time: this machine is sometimes slow. */
  for (let i = 0; i < 6000 && t.m.picturesComing(); i += 1) { await wait(10); if (!t.m.picturesComing()) map = await w.look(); }
  return map;
};

try {
  await publish(P, worldDoc('phys', PHYS, { worlds: [[M, 'math'], [C, 'chem']] }));
  await publish(M, worldDoc('math', MATH, { worlds: [[P, 'phys']] }));
  await publish(C, worldDoc('chem', CHEM, { worlds: [[P, 'phys']] }));
  service.readable = [P, M, C];
  const anna = await person('role-anna'), ben = await person('role-ben');

  /* == 1. Sealing ===================================================================================================================== */
  {
    const m = maker, secret = JSON.stringify({ v: 1, has: [['geheimer-turm', 0]] });
    const text = await m.sealForHolder(anna.holder, P, secret);
    assert.match(text, /^h1\./);
    assert.equal(text.includes('geheimer'), false);
    assert.equal(await m.openForHolder(anna.holder, P, text), secret);
    assert.deepEqual([await m.openForHolder(ben.holder, P, text), await m.openForHolder(anna.holder, M, text), await m.openForHolder(anna.holder, P, `${text.slice(0, -4)}AAAA`), await m.openForHolder({ kind: 'local', id: 'x' }, P, text)], [null, null, null, null]);
    const length = async (n) => (await m.sealForHolder(anna.holder, P, 'x'.repeat(n))).split('.')[3].length;
    const [a, b, c] = [await length(10), await length(16_000), await length(16_385)];
    assert.ok(a === b && c > b, `padded: ${a} ${b} ${c}`);
    /* Four lengths in all, up to the largest picture there may be: how much is proved elsewhere cannot be read off. */
    assert.equal(new Set(await Promise.all(Array.from({ length: 22 }, (_, i) => length(i * 4096)))).size, 4);
    const [seat, other] = [await m.newSeatPairs(), await m.newSeatPairs()];
    const seatOf = (s) => ({ kind: 'seat', seatId: 's', token: 't', wrapPublicKey: s.wrapPublicKey, wrapPrivate: s.wrapPrivateKey });
    const forSeat = await m.sealForHolder(seatOf(seat), P, secret);
    assert.deepEqual([await m.openForHolder(seatOf(seat), P, forSeat), await m.openForHolder(seatOf(other), P, forSeat)], [secret, null]);
    const local = { kind: 'local', id: 'browser' };
    const here = await m.sealForHolder(local, P, secret);
    assert.deepEqual([here, await m.openForHolder(local, P, here), await m.openForHolder(anna.holder, P, here)], [`o1.${secret}`, secret, null]);
    assert.deepEqual(m.placesToSend([{ flow: m.PICTURE_FLOW, step: '', visited: [], at: 1, picture: here }, { flow: 'f', step: 's', visited: [], at: 1 }]).map((p) => p.flow), ['f'], 'what is not sealed never goes out');

    /* The batch as it is posted: the area opens it (a teacher sees the places) and finds the picture closed. */
    const target = { areaId: CLASS, intake: intake.publicKey };
    const batch = await m.sealBatch(P, anna.holder, target, { v: 1, kind: 'position', positions: [{ flow: 'story', step: 's2', visited: ['s1'], at: 5 }, { flow: m.PICTURE_FLOW, step: '', visited: [], at: 6, picture: text }] });
    assert.equal(JSON.stringify(batch).includes('geheimer'), false);
    const teacher = await m.openForArea(intake.privateKey, { ...batch, key: batch.keyForArea });
    assert.deepEqual([teacher.positions[0].step, teacher.positions[1].picture], ['s2', text], 'the area reads the places');
    assert.equal(JSON.stringify(teacher).includes('geheimer'), false);
    const asArea = { kind: 'role', roleId: 'area', wrapPublicKey: intake.publicKey, wrapPrivate: async () => intake.privateKey };
    assert.equal(await m.openForHolder(asArea, P, teacher.positions[1].picture), null, 'the key of the area does not open the picture');
    const mine = await m.openOwn(anna.holder, { ...batch, key: batch.keyForHolder });
    assert.equal(await m.openForHolder(anna.holder, P, mine.positions[1].picture), secret, 'the holder does');
    ok('sealing: only the holder opens a picture; the area opens the batch and finds it closed; bound to its base; padded; seats; without an account it stays here');
  }

  /* == 2. Places ====================================================================================================================== */
  {
    const m = maker, pic = (at, picture = `h1.${at}`) => ({ flow: m.PICTURE_FLOW, step: '', visited: [], at, picture });
    const story = (at, step, more = {}) => ({ flow: 'story', step, visited: [step], at, ...more });
    const both = m.absorb(m.absorb(m.EMPTY_PROGRESS, { kind: 'position', positions: [story(5, 's2'), pic(9)] }), { kind: 'position', positions: [story(7, 's3'), pic(4)] }).positions;
    assert.deepEqual([both.get('story').step, both.get(m.PICTURE_FLOW).picture], ['s3', 'h1.9'], 'each place by its own time');
    assert.equal(m.mergePosition(pic(3), { flow: m.PICTURE_FLOW, step: '', visited: [], at: 8 }).picture, 'h1.3', 'a younger place without a picture keeps the older one');
    /* An old client: it knows nothing of `picture`, spreads what it does not know, and sends every place again. */
    const oldMerge = (a, b) => { if (a === undefined) return b; const [older, newer] = b.at >= a.at ? [a, b] : [b, a]; const { done: _d, ...rest } = newer; return { ...rest, ...(older.done || newer.done ? { done: true } : {}) }; };
    const oldClient = (bodies) => { const all = new Map(); for (const body of bodies) for (const p of body.positions) all.set(p.flow, oldMerge(all.get(p.flow), p)); return { kind: 'position', positions: [...all.values()] }; };
    const passed1 = m.absorb(m.EMPTY_PROGRESS, oldClient([{ positions: [story(5, 's2'), pic(9)] }, { positions: [story(8, 's4', { done: true })] }])).positions;
    assert.deepEqual([passed1.get('story').step, passed1.get('story').done, passed1.get(m.PICTURE_FLOW).picture], ['s4', true, 'h1.9']);
    const many = Array.from({ length: 400 }, (_, i) => ({ flow: `flow-${i}`, step: 's', visited: Array.from({ length: 80 }, (__, k) => `step-${k}-${i}`), at: i + 1 }));
    const full = m.placesToSend([...many, pic(9, `h1.${'A'.repeat(110_000)}`)]);
    assert.deepEqual([full.length, full.some((p) => p.flow === m.PICTURE_FLOW)], [400, false], 'too large: the picture stays behind, never a place');
    assert.equal(m.placesToSend([...many.slice(0, 20), pic(9)]).length, 21);
    /* A picture that grows too long loses proofs, the oldest first — never a tower. */
    const has = Array.from({ length: 1500 }, (_, i) => [m.shortId(`00000000-0000-7000-8000-${String(i).padStart(12, '0')}`), 1_800_000_000 + i]);
    const proofs = Array.from({ length: m.IN_MAX }, (_, i) => [`some/long/lasting/name/${i}`, 1_700_000_000 + i, 0]);
    const long = m.textOf({ v: 1, at: 1, map: ['', 0], seen: '', has, asked: [], from: [['x', '', '']], in: proofs });
    const read = m.readPicture(long);
    assert.ok(long.length < 90_000 && read.has.length === 1500 && (read.in.length === m.IN_MAX || Math.min(...read.in.map((x) => x[1])) > 1_700_000_000), `${long.length} characters, ${read.in.length} proofs`);
    assert.deepEqual([m.readPicture('{'), m.readPicture('{"v":2}'), m.readPicture(null)], [null, null, null]);
    /* What reads the places does not trip over it: no flow of that name, and nobody „was here" because of it. */
    const only = new Map([[m.PICTURE_FLOW, pic(9)]]);
    assert.deepEqual([[...m.learnerFlows({ docs: () => [], entity: () => undefined }, only)].length, m.leftSomething({ answers: { size: 0 }, positions: only, runs: { size: 0 }, values: {} })], [0, false]);
    /* Not opened since the rules changed: nothing falls yet. A part of a world: what is not loaded stays as it was; without a whole picture none. */
    const towers = new Map([['a', { conquered: true, fallsAt: 5_000_000 }], ['b', { conquered: false, fallsAt: null }], ['c', { conquered: true, fallsAt: null }]]);
    const input = { towers, knownUntil: (n) => (n === 'known' ? 9_000_000 : n === 'lost' ? 0 : undefined), asked: ['known', 'lost', 'nowhere'], map: ['at', 3], seen: 'S', partial: false, settled: true, proofs: { from: [], in: [] }, had: null, now: 1_000_000 };
    const whole = m.pictureOf(input);
    assert.deepEqual([whole.has, whole.asked, whole.map, m.pictureOf({ ...input, settled: false }).has, m.pictureOf({ ...input, partial: true })], [[['a', 5000], ['c', 0]], [['known', 9000], ['lost', 0]], ['at', 3], [['a', 0], ['c', 0]], null]);
    const part = m.pictureOf({ ...input, towers: new Map([['b', { conquered: true, fallsAt: 7_000_000 }]]), partial: true, map: ['later', 9], had: whole });
    assert.deepEqual([sorted(part.has.map((x) => x.join())), part.map], [['a,5000', 'b,7000', 'c,0'], ['at', 3]]);
    ok('places: merge by their own time; an old client passes the picture on; a batch too large leaves out the picture, never a place; never a tower');
  }

  /* == 3. A win in one world opens a tower in another =================================================================================== */
  const laptop = newDisk(), phone = newDisk();
  let fallsAt = 0;
  {
    const t = await tab(anna, laptop);
    const { m } = t;
    const math = await open(t, M);
    let map = await settle(t, math);
    assert.deepEqual([map.won, map.ready], [[], ['math/free', 'math/sums']], 'never answered in physics: the need holds from the first day');
    assert.equal(m.besideOf(math.learner).outer('@@phys:@phys/t1', Date.now()), 'lacks');
    const phys = await open(t, P);
    await settle(t, phys);
    await phys.answer('phys/q1');
    map = await phys.look();
    assert.deepEqual(map.won, ['phys/t1']);
    fallsAt = map.state.towers.get(phys.idOf('phys/t1')).fallsAt;
    assert.ok(map.picture !== null && map.picture.has.length === 1);
    /* The same tab: at once, without a word to the service. */
    const n = service.log.length;
    map = await math.look();
    assert.deepEqual(map.ready, ['math/force', 'math/free', 'math/sums'], 'the win in physics opens the tower in mathematics');
    /* Whoever looks at another world names the kinds it wants; a read of all kinds is physics' own (it fetches, then sends its new picture, by a timer). */
    assert.deepEqual(since(n).filter((l) => l.library === P && l.kinds !== null).map((l) => `${l.path} ${l.kinds}`), []);
    await phys.send(); await wait();
    const batch = service.rows.find((r) => r.libraryId === P && r.kind === 'position');
    const teacher = await m.openForArea(intake.privateKey, { ...batch, key: batch.keyForArea });
    const sealed = teacher.positions.find((p) => p.flow === m.PICTURE_FLOW).picture;
    assert.ok(sealed.startsWith('h1.') && !JSON.stringify(teacher).includes(m.shortId(phys.idOf('phys/t1'))));
    assert.equal(m.readPicture(await m.openForHolder(anna.holder, P, sealed)).has[0][0], m.shortId(phys.idOf('phys/t1')));
    assert.equal(await m.openForHolder(ben.holder, P, sealed), null);
    ok('a win in physics opens the tower in mathematics at once in this tab; the posted batch keeps the picture closed for the area');

    /* Nothing new: nothing is written again. */
    const posts = service.log.filter((l) => l.method === 'POST' && l.path.endsWith('batches')).length;
    await phys.look(); await phys.send(); await wait();
    assert.ok(service.log.filter((l) => l.method === 'POST' && l.path.endsWith('batches')).length - posts <= 1);
    const settled = service.log.filter((l) => l.method === 'POST' && l.path.endsWith('batches')).length;
    await phys.look(); await phys.send(); await wait();
    assert.equal(service.log.filter((l) => l.method === 'POST' && l.path.endsWith('batches')).length, settled, 'the map looks again: no new batch');

    /* Exactly until its time, from the picture alone. */
    const outer = m.besideOf(math.learner).outer;
    const n2 = service.log.length;
    const at = Math.floor(fallsAt / 1000) * 1000;
    assert.deepEqual([outer('@@phys:@phys/t1', at - 1), outer('@@phys:@phys/t1', at + 1), outer('@@phys:@phys/t2', at - 1)], ['has', 'lacks', 'lacks']);
    assert.equal(service.log.length, n2);
    math.close(); phys.close();
    ok('the exact time: until the second the tower falls there, not after it — nothing is asked and nothing computed');
  }
  {
    /* Another device: only mathematics is opened there. */
    const t = await tab(anna, phone);
    const n = service.log.length;
    const math = await open(t, M);
    let map = await settle(t, math);
    assert.deepEqual(map.ready, ['math/force', 'math/free', 'math/sums']);
    assert.deepEqual([wholeReads(n, P), wholeReads(n, C), t.m.loadedStores().map((s) => s.libraryId)], [0, 0, [M]], 'physics is never loaded');
    /* Reloaded without a network: what the device saw last holds. */
    math.close();
    const gone = await tab(anna, phone);
    const alone = await open(gone, M, { offline: true });
    map = await settle(gone, alone);
    service.off = false;
    assert.deepEqual(map.ready, ['math/force', 'math/free', 'math/sums']);
    alone.close();
    /* Weeks later: fallen by time, and nobody computed anything. */
    const t3 = await tab(anna, phone);
    shift += fallsAt - Date.now() + 5000;
    const n3 = service.log.length;
    const later = await open(t3, M);
    map = await settle(t3, later);
    assert.deepEqual(map.ready, ['math/free', 'math/sums'], 'the tower there has fallen: the way here closes');
    assert.equal(wholeReads(n3, P), 0);
    later.close();
    ok('another device and later days: the same picture, physics never loaded; the tower falls there by time and closes the way here');
  }

  /* == 4. Proofs ======================================================================================================================== */
  {
    const t = await tab(ben);
    const { m } = t;
    /* Ben answers physics q2 (it covers mathematics "add") — physics is open, mathematics is not. */
    const phys = await open(t, P);
    const when = Date.now() - 3 * 3_600_000;
    await phys.answer('phys/q2', 1, {}, when);
    phys.close();
    /* A new tab: only mathematics. */
    const t2 = await tab(ben);
    const n = service.log.length;
    const math = await open(t2, M);
    let map = await settle(t2, math);
    const sums = () => map.state.towers.get(math.idOf('math/sums'));
    assert.deepEqual([map.won, wholeReads(n, P), t2.m.loadedStores().map((s) => s.libraryId)], [['math/sums'], 0, [M]], 'won in mathematics by an answer in physics');
    const counted = map.state.answers.get(math.cardOf('math/add').key) ?? [...map.state.answers.values()].flat();
    assert.deepEqual(counted.map((a) => a.at), [Math.floor(when / 1000) * 1000], 'with the time of the answer');
    assert.equal(math.learner.progress.answers.size, 0, 'the answer itself stays where it was given');
    assert.equal(service.rows.filter((r) => r.libraryId === M && r.kind === 'answers').length, 0);
    const first = sums().fallsAt;
    ok('an answer in physics wins a tower in mathematics, with only mathematics loaded, at the time of the answer; stored once, over there');

    /* What does not count: wrong, a vote of a class session, the preview; and a wrong one takes nothing away. */
    const p2 = await open(t2, P);
    await p2.answer('phys/q2', 0);
    await p2.answer('phys/q2', 1, { via: 'podglad' });
    map = await settle(t2, math);
    assert.deepEqual([map.won, sums().fallsAt], [['math/sums'], first]);
    const near = { libraryId: P, handle: 'phys', worlds: [{ id: M, handle: 'math' }], sessions: new Set(['session-1']), map: { v: 1, ids: [], refs: [], needs: [], outer: [], asks: [], proves: [['q', ['@@math:@math/add']]], provesRefs: ['phys/q'] } };
    const proving = m.provingInto(M, [near]);
    assert.deepEqual([proving.length, m.provingInto(M, [{ ...near, home: M.toLowerCase() }]).length, m.provingInto(M, [{ ...near, home: C.toLowerCase() }]).length], [1, 0, 1], 'an addition proves nothing in its own home');
    const given = [{ question: 'q', at: 1_000_000, correctness: 1 }, { question: 'q', at: 2_000_000, correctness: 1, via: 'session-1' }, { question: 'q', at: 3_000_000, correctness: 1, via: 'podglad' }, { question: 'q', at: 4_000_000, correctness: 0.4 }, { question: 'other', at: 5_000_000, correctness: 1 }, { question: 'q', at: 1_000_400, correctness: 1 }];
    const got = await m.collectProofs(proving, () => true, null, async () => ({ answers: given, now: 'N1' }));
    assert.deepEqual(got.proofs.in, [['math/add', 1000, 0]], 'one right answer, once');
    ok('a wrong answer, a vote and the preview prove nothing, and a wrong one takes nothing away; the same answer counts once');

    /* Only what is new is read; a changed "covers" is read from the beginning; a neighbour out of reach keeps what it proved. */
    const marks = [];
    const read = (answers, now) => async (_id, from) => { marks.push(from); return { answers, now }; };
    let kept = (await m.collectProofs(proving, () => true, got.proofs, read([{ question: 'q', at: 9_000_000, correctness: 1 }], 'N2'))).proofs;
    assert.deepEqual([marks.at(-1), kept.in.map((x) => x[1])], ['N1', [9000, 1000]]);
    const off1 = await m.collectProofs(proving, () => true, kept, async () => null);
    assert.deepEqual([off1.whole, off1.proofs], [false, kept]);
    const both = m.provingInto(M, [{ ...near, map: { ...near.map, proves: [['q', ['@@math:@math/add', '@@math:@math/f1']]] } }]);
    kept = (await m.collectProofs(both, () => true, kept, read(given, 'N3'))).proofs;
    assert.deepEqual([marks.at(-1), sorted(kept.in.map((x) => x[0]))], [null, ['math/add', 'math/f1']]);
    assert.deepEqual((await m.collectProofs([], (id) => id !== m.shortId(P), kept, read([], ''))).proofs, kept, 'not readable any more: it stays');
    assert.deepEqual((await m.collectProofs([], () => true, kept, read([], ''))).proofs, { from: [], in: [] }, 'readable, and it proves nothing here any more: it goes');
    const lots = Array.from({ length: 400 }, (_, i) => ({ question: 'q', at: (i + 1) * 1_000_000, correctness: 1 }));
    const few = (await m.collectProofs(proving, () => true, null, read(lots, 'N'))).proofs.in;
    assert.deepEqual([few.length, few[0][1]], [m.IN_PER_QUESTION, 400_000], 'per question only the youngest');
    ok('proofs: only what is new is read; a changed "covers" from the beginning; out of reach: what it proved stays; the lists stay short');

    /* Through a third world: chemistry proves physics q2, and that proves mathematics "add". */
    const chem = await open(t2, C);
    await chem.answer('chem/at1');
    map = await settle(t2, math);
    const proven = m.besideOf(math.learner).proven.get(math.idOf('math/add'));
    assert.deepEqual([proven.length, sorted(new Set(proven.map((x) => x.source)))], [2, [P, C]]);
    assert.ok(sums().fallsAt > first, 'and the tower stands longer');

    /* The model: proofs coming and going change it exactly as if it were built anew. */
    const { model, state } = map;
    const answers = [...math.learner.progress.answers.values()];
    const anew = (options) => m.buildModel(model, answers.map((a) => ({ key: a.key, at: a.at, correctness: a.correctness })), state.now, options);
    const plain = (s) => JSON.stringify([...s.towers].map(([id, x]) => [id, x.conquered, x.fallsAt]).sort());
    const without = m.applyProven(model, state, undefined, state.now);
    assert.equal(plain(without), plain(anew({ ...state.options, proven: undefined })));
    assert.equal(plain(m.applyProven(model, without, state.options.proven, state.now)), plain(state));
    ok('a chain over three worlds proves too; the model with and without the proofs is the one built anew');

    /* An author takes the "covers" away: what it proved goes with it. */
    chem.close(); p2.close(); math.close();
    const keep = service.entries.get(P), base = written.get(P);
    await publish(P, worldDoc('phys', { ...PHYS, t2: { needs: ['@phys/t1'], q: { q2: [] } } }, { worlds: [[M, 'math'], [C, 'chem']] }));
    const t3 = await tab(ben);
    const m3 = await open(t3, M);
    assert.deepEqual((await settle(t3, m3)).won, []);
    m3.close();
    service.entries.set(P, keep); written.set(P, base);
    ok('an author removes the "covers": the proof goes, the answer stays');
  }

  /* == 5. What cannot be read ================================================================================================================= */
  {
    const t = await tab(anna);
    service.readable = [M];
    const n = service.log.length;
    const math = await open(t, M);
    const map = await settle(t, math);
    const b = t.m.besideOf(math.learner);
    assert.deepEqual([map.ready, b.outer('@@phys:@phys/t1', Date.now()), b.outer('@@nobody:@x/y', Date.now()), b.nearOf('@@phys:@phys/t1'), b.thereOf('@@phys:@phys/t1')], [['math/force', 'math/free', 'math/sums'], 'away', 'away', null, null], 'a world that cannot be read holds nobody up and shows nothing');
    assert.equal(since(n).filter((l) => l.library === P).length, 0, 'and is not asked for');
    math.close();
    service.readable = [P, M, C];
    ok('a closed world: away — nothing held up, nothing asked, nothing to show');

    /* A circle over the border, and a tower that went to a third world. */
    const [keepP, keepM, base] = [service.entries.get(P), service.entries.get(M), written.get(P)];
    await publish(P, worldDoc('phys', { t1: { needs: ['@@math:@math/force'], q: { q1: [] } }, t3: { q: { q3: [] } } }, { worlds: [[M, 'math']] }));
    const t2 = await tab(anna);
    const m2 = await open(t2, M);
    const map2 = await settle(t2, m2);
    assert.equal(t2.m.besideOf(m2.learner).outer('@@phys:@phys/t1', Date.now(), m2.idOf('math/force')), 'away');
    assert.deepEqual(map2.ready, ['math/force', 'math/free', 'math/sums'], 'two towers that need each other hold nobody');
    m2.close();
    await publish(P, worldDoc('phys', { t3: { q: { q3: [] } } }, { worlds: [[M, 'math']], movedTo: [{ id: X }] }));
    /* What went there keeps its lasting name. */
    await publish(X, { ...worldDoc('phys', { t1: { q: { q1: [] } } }), settings: { handle: 'optics', worlds: [], groups: [GROUP], from: [{ id: P, at: '2026-12-26', was: {} }] } });
    service.readable = [P, M, X];
    const t4 = await tab(anna);
    const m4 = await open(t4, M);
    await settle(t4, m4);
    const there = t4.m.besideOf(m4.learner).thereOf('@@phys:@phys/t1');
    assert.deepEqual([there?.near.libraryId, there?.ref, t4.m.besideOf(m4.learner).outer('@@phys:@phys/t1', Date.now())], [X, '@phys/t1', 'unknown'], 'the tower stands in the third world now; what she did where it stood counts there, so nothing is held against her before its first picture (4d)');
    m4.close();
    service.entries.set(P, keepP); service.entries.set(M, keepM); service.readable = [P, M, C]; written.set(P, base);
    ok('a circle across the border holds nobody; a tower that moved is looked for where it went');
  }

  /* == 6. The quiet run ==================================================================================================================== */
  {
    const carl = await person('role-carl');
    /* What a run needs, counting: which worlds are opened, and that only one is worked on at a time. */
    const env = (m, o = {}) => ({ calm: o.calm ?? (() => true), cellular: o.cellular ?? (() => false), breath: async () => undefined, ...(o.open === undefined ? {} : { open: o.open }) });
    const pictureOn = async (m, someone, id) => {
      const texts = [];
      for (const r of service.rows.filter((x) => x.libraryId === id && x.kind === 'position' && x.holderRoleId === someone.roleId)) {
        const body = await m.openOwn(someone.holder, { ...r, key: r.keyForHolder });
        for (const p of body.positions) if (p.flow === m.PICTURE_FLOW) texts.push([p.at, p.picture, r.areaId]);
      }
      const last = texts.sort((a, b) => b[0] - a[0])[0];
      return last === undefined ? null : { ...m.readPicture(await m.openForHolder(someone.holder, id, last[1])), area: last[2] };
    };
    const names = async (id, picture) => { const base = service.entries.get(id); return sorted(picture.has.map(([x]) => base.find((r) => maker.shortId(r.entryId) === x).name.split('|')[1])); };

    /* Carl learned in physics on a device that knew no pictures; his answers and places go to a class. */
    const old = await tab(carl);
    const phys = await open(old, P, { areaId: CLASS });
    await phys.answer('phys/q1', 1, {}, Date.now() - 60_000);
    await phys.answer('phys/q3', 1, {}, Date.now() - 50_000);
    await phys.learner.keepModelValues({ [old.m.MEASURE_SINCE_KEY]: Date.now() - 70_000 });
    await phys.learner.keepPosition({ flow: 'a-story', step: 's2', visited: ['s1', 's2'], at: Date.now() });
    await phys.send();
    phys.close();
    const place = service.rows.find((r) => r.libraryId === P && r.areaId === CLASS && r.kind === 'position').batchId;

    const t = await tab(carl);
    const { m } = t;
    const math = await open(t, M);
    let map = await settle(t, math);
    assert.equal(m.besideOf(math.learner).outer('@@phys:@phys/t1', Date.now()), 'unknown');
    assert.deepEqual(map.ready, ['math/force', 'math/free', 'math/sums'], 'he learned there, and there is no picture yet: it holds nobody up');
    const others = () => JSON.stringify(service.rows.filter((r) => r.holderRoleId === carl.roleId && r.kind !== 'position').map((r) => r.batchId));
    const [before, reads] = [others(), service.log.length];
    let done = await m.runOnce(t.me, carl.holder, M, env(m));
    assert.deepEqual(done, { whole: true, looked: 2, opened: [P], wrote: [P] }, 'physics has no picture; in chemistry he never was');
    assert.deepEqual([wholeReads(reads, C), wholeReads(reads, M), m.loadedStores().map((s) => s.libraryId)], [0, 0, [M]], 'the world he works in stays the only one in the tab');
    assert.equal(others(), before, 'a run writes no value and no answer');
    assert.ok(service.rows.some((r) => r.batchId === place), 'the place of the class is not touched');
    let made = await pictureOn(m, carl, P);
    assert.deepEqual([made.area, await names(P, made)], [OWN, ['phys/t1', 'phys/t3']]);
    await wait();
    map = await math.look();
    assert.equal(m.besideOf(math.learner).outer('@@phys:@phys/t1', Date.now()), 'has');
    done = await m.runOnce(t.me, carl.holder, M, env(m));
    assert.deepEqual([done.whole, done.opened, done.wrote], [true, [], []], 'the second time nothing is opened');
    ok('the run: only the world that needs it is opened; a second run opens none; no value, no answer, no place of a class is touched');

    /* The same picture as the map of physics makes itself. */
    const own = await tab(carl);
    const there = await open(own, P, { areaId: CLASS });
    const shown = await settle(own, there);
    assert.deepEqual([shown.won, shown.picture === null || shown.picture.has.length === made.has.length], [['phys/t1', 'phys/t3'], true]);
    assert.deepEqual(sorted(made.has.map(([id, falls]) => `${id}:${falls}`)), sorted([...shown.state.towers].filter(([, x]) => x.conquered).map(([id, x]) => `${m.shortId(id)}:${Math.floor(x.fallsAt / 1000)}`)));
    /* On this other device he goes on: a new answer, and one in chemistry that proves q2 (and with it mathematics). */
    await there.answer('phys/q1');
    there.close();
    const chem = await open(own, C);
    await chem.answer('chem/at1');
    chem.close();
    t.go();
    done = await m.runOnce(t.me, carl.holder, M, env(m));
    assert.deepEqual([done.whole, sorted(done.opened), sorted(done.wrote)], [true, [P, C], [P, C]]);
    made = await pictureOn(m, carl, P);
    assert.deepEqual([await names(P, made), made.in.map((x) => x[0]), await names(C, await pictureOn(m, carl, C))], [['phys/t1', 'phys/t2', 'phys/t3'], ['phys/q2'], ['chem/atoms']], 'the proof from chemistry won a tower in physics');
    assert.deepEqual((await m.runOnce(t.me, carl.holder, M, env(m))).opened, []);
    const place2 = await m.openOwn(carl.holder, (() => { const r = service.rows.find((x) => x.batchId === place) ?? service.rows.find((x) => x.libraryId === P && x.areaId === CLASS && x.kind === 'position'); return { ...r, key: r.keyForHolder }; })());
    assert.equal(place2.positions.find((p) => p.flow === 'a-story').step, 's2', 'the story goes on where he was');
    ok('the run makes the picture the map makes; new answers and proofs of another device bring a new one; the story keeps its place');

    /* An author changes the world: once more. An old service that ignores `kinds`: the same. */
    service.oldKinds = true;
    await publish(P, worldDoc('phys', { ...PHYS, t4: { q: { q4: [] } } }, { worlds: [[M, 'math'], [C, 'chem']] }), { again: true });
    const t2 = await tab(carl);
    const m2 = await open(t2, M);
    done = await t2.m.runOnce(t2.me, carl.holder, M, env(t2.m));
    assert.deepEqual([done.whole, done.opened], [true, [P]]);
    assert.deepEqual((await t2.m.runOnce(t2.me, carl.holder, M, env(t2.m))).opened, []);
    service.oldKinds = false;
    /* A world without a height map: opened once for it, and never again (this device keeps it). */
    await publish(C, worldDoc('chem', CHEM, { worlds: [[P, 'phys']] }), { height: false, again: true });
    const d3 = newDisk();
    const t3 = await tab(carl, d3);
    const m3 = await open(t3, M);
    done = await t3.m.runOnce(t3.me, carl.holder, M, env(t3.m));
    assert.deepEqual([done.whole, done.opened.filter((x) => x === C).length > 0], [true, true]);
    const t4 = await tab(carl, d3);
    const m4 = await open(t4, M);
    const again = await t4.m.runOnce(t4.me, carl.holder, M, env(t4.m));
    assert.deepEqual([again.whole, again.opened], [true, []]);
    m2.close(); m3.close(); m4.close();
    ok('a changed world is read once more; an old service gives the same; a world without a height map is opened once for it');

    /* Interrupted anywhere: no throw, the old picture stands until a new one is there, and the next run goes on. */
    await publish(C, worldDoc('chem', CHEM, { worlds: [[P, 'phys']] }), { again: true });
    let stops = 0, wrote = 0;
    for (const after of [0, 1, 3, 5, 8, 12, 17, 23, 30]) {
      await publish(P, worldDoc('phys', { ...PHYS, [`n${after}`]: { q: { [`qn${after}`]: [] } } }, { worlds: [[M, 'math'], [C, 'chem']] }), { again: true });
      const i = await tab(carl);
      let left = after;
      const cut = await i.m.runOnce(i.me, carl.holder, M, env(i.m, { calm: () => (left -= 1) >= 0 }));
      if (!cut.whole) stops += 1;
      wrote += cut.wrote.length;
      const p = await pictureOn(i.m, carl, P);
      assert.ok(p !== null && p.has.length === 3, `after ${after} questions: ${JSON.stringify(cut)}`);
      const rest = await i.m.runOnce(i.me, carl.holder, M, env(i.m));
      assert.equal(rest.whole, true);
    }
    assert.ok(stops >= 6, `${stops} interrupted, ${wrote} written before it`);
    /* No network at all, and on mobile data nothing that is not on the device. */
    const i = await tab(carl);
    service.off = true;
    assert.deepEqual([(await i.m.runOnce(i.me, carl.holder, M, env(i.m)).catch((e) => ({ whole: `threw ${e.constructor.name}`, wrote: [] }))).wrote], [[]]);
    service.off = false;
    await publish(P, worldDoc('phys', PHYS, { worlds: [[M, 'math'], [C, 'chem']] }), { again: true });
    const j = await tab(carl);
    assert.deepEqual((({ whole, opened }) => [whole, opened])(await j.m.runOnce(j.me, carl.holder, M, env(j.m, { cellular: () => true }))), [false, []], 'mobile data: a world that is not on this device waits');
    ok(`interrupted at nine places (${stops} times before the end): the old picture stands, the next run finishes; no network and mobile data`);

    /* Two devices at once, each with something of its own. */
    const [a, b] = [await tab(carl), await tab(carl)];
    a.go();
    const both = await Promise.all([a.m.runOnce(a.me, carl.holder, M, env(a.m)), b.m.runOnce(b.me, carl.holder, M, env(b.m))]);
    assert.ok(both.every((x) => x.whole));
    const p = await pictureOn(a.m, carl, P);
    assert.equal(p.has.length, 3);
    assert.equal(service.rows.filter((r) => r.libraryId === P && r.holderRoleId === carl.roleId && r.kind === 'position' && r.areaId === OWN).length, 1);
    math.close();
    ok('two devices at once: one picture, whole');

    const H = 3_600_000, now = 100 * DAY;
    const next = (o) => (m.nextRunAt({ last: now, tried: 0, proved: null, now, ...o }) - now) / 60_000;
    assert.deepEqual([next({ last: 0 }), next({ last: now - 49 * H }), next({ last: now - 49 * H, tried: now }), next({}), next({ last: now - 2 * H, tried: now }), next({ proved: now, tried: now - H }), next({ last: now - 47 * H })], [0, 0, 10, 60, 60, 5, -46 * 60]);
    ok('when: at once after two days, else every hour; five minutes after an answer that proves something elsewhere');
  }

  /* == 7. A group of three made-up worlds, a learner halfway ============================================================================= */
  {
    /* The first seed whose third world needs towers of the first one. */
    let group = [];
    for (let seed = 1; !(group[2]?.facts.outerNeeds ?? []).some(([, ref]) => ref.startsWith('@@w1:')); seed += 1) group = madeUpGroup(3, { seed });
    for (const w of group) await publish(w.id, w.doc);
    service.readable = group.map((w) => w.id);
    const dora = await person('role-dora');
    const t = await tab(dora);
    const { m } = t;
    const first = await open(t, group[0].id);
    for (const a of madeUpAnswers(first.base.cards, { learner: 4 })) first.learner.record(first.base.cards.find((c) => c.key === a.key), 1, {}, a.at);
    await first.learner.flush();
    first.close();
    const t2 = await tab(dora);
    const last = await open(t2, group[2].id);
    const done = await t2.m.runOnce(t2.me, dora.holder, group[2].id, { calm: () => true, cellular: () => false, breath: async () => undefined });
    assert.ok(done.whole && done.wrote.includes(group[0].id));
    await wait();
    const map = await settle(t2, last);
    const outer = [...map.model.towers.values()].filter((x) => x.outer !== undefined);
    assert.ok(outer.length > 0);
    const states = outer.flatMap((x) => x.outer.map((ref) => t2.m.besideOf(last.learner).outer(ref, Date.now(), x.id)));
    assert.ok(states.includes('has') && !states.includes('away'), JSON.stringify(states));
    last.close();
    ok(`a made-up group: ${outer.length} towers of world 3 need others (${states.filter((x) => x === 'has').length} of ${states.length} there), without loading them; the run made ${done.wrote.length} pictures`);
  }

  /* == 8. Without an account; reading quietly ================================================================================================= */
  {
    service.readable = [P, M, C];
    /* The group above took the same ids: these worlds once more. */
    await publish(P, worldDoc('phys', PHYS, { worlds: [[M, 'math'], [C, 'chem']] }));
    await publish(M, worldDoc('math', MATH, { worlds: [[P, 'phys']] }));
    const nobody = { kind: 'local', id: 'this-browser' };
    const t = await tab(await person('role-lender'));
    const { m } = t;
    const phys = await open(t, P, { holder: nobody });
    await phys.look();
    await phys.answer('phys/q1');
    await phys.answer('phys/q2');
    assert.equal((await phys.look()).picture.has.length, 2);
    await phys.send();
    phys.close();
    service.signedOut = false;
    const kept = [...t.d.idb].find(([k]) => k.startsWith(`progress|local:${P}`));
    assert.ok(JSON.stringify(kept[1]).includes('o1.{'), 'the picture lies beside the progress of this browser');
    assert.equal(service.rows.filter((r) => r.libraryId === P && r.holderRoleId === 'role-lender').length, 0, 'and nothing went out');
    m.forgetPictures();
    /* Mathematics names physics; physics is open to everybody — or not. */
    for (const open1 of [false, true]) {
      service.open = new Set(open1 ? [P, M] : [M]);
      m.forgetNear();
      const math = await open(t, M, { holder: nobody });
      const map = await settle(t, math);
      const outer = m.besideOf(math.learner).outer('@@phys:@phys/t1', Date.now());
      assert.deepEqual([outer, map.won], open1 ? ['has', ['math/sums']] : ['away', []]);
      math.close();
      service.signedOut = false;
    }
    service.open = new Set();
    ok('without an account: the picture stays in this browser, open worlds that this one names count, closed ones do not');

    /* Two persons in one account (a parent and a child): the service gives the batches of both, each opens only their own. */
    {
      const parent = await person('role-parent'), child = await person('role-child');
      const target = { areaId: OWN, intake: null }, answer = { id: 'a1', key: 'k', question: 'q', direction: '', fingerprint: '', at: Date.now(), correctness: 1 };
      const put = async (who, body) => { service.rows.push({ ...await m.sealBatch(P, who.holder, target, { v: 1, ...body }), createdAt: stamp() }); };
      service.who = 'role-child'; service.also = 'role-parent';
      await put(parent, { kind: 'position', positions: [{ flow: 'story', step: 's1', visited: [], at: 5 }] });
      await put(parent, { kind: 'answers', answers: [answer] });
      assert.deepEqual([await m.answeredThere(child.holder, P), (await m.readOwn(child.holder, P, ['position'], null)).any, await m.newerThere(child.holder, P, '')], [false, false, false], 'what the other person did is not theirs');
      assert.equal(await m.keepPictureIn(child.holder, P, target, await m.sealForHolder(child.holder, P, 'x')), true, 'their picture is kept beside the places of the other person');
      assert.deepEqual([await m.answeredThere(child.holder, P), await m.answeredThere(parent.holder, P), service.rows.filter((r) => r.holderRoleId === 'role-parent').length], [true, true, 2]);
      service.also = null;
      ok('two persons in one account: what one did elsewhere counts for nobody else, and the picture of each is kept');
    }

    const big = await m.memoryBase(madeUpGroup(1, { towers: 60, questions: 300 })[0].doc);
    const [fast, quiet] = [await big.lib.cards('learn'), await new big.lib.constructor(big.lib.store, false).cards('learn', { quiet: true })];
    assert.deepEqual([quiet.cards.length, quiet.cards.map((c) => c.key).join()], [fast.cards.length, fast.cards.map((c) => c.key).join()]);
    ok('cards read quietly are the same cards');

    /* Making a height map stops the page for as long as it takes: beside the map only for small worlds. */
    const large = await m.memoryBase(madeUpGroup(1, { towers: 160, questions: 160 })[0].doc);
    assert.deepEqual([(await m.smallHeightMap(big.lib)).ids.length, await m.smallHeightMap(large.lib)], [60, null]);
    ok('a height map nobody stored is made in the quiet only for a small world');
  }
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`\n${passed} checks passed`);
