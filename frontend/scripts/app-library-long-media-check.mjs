/**
 * 2026-12-23 — LONG RECORDINGS IN A LIBRARY (cogita/media/fileLimit.ts, LibraryStore.upload/openFile/fileBlob, mediaStore.ts
 * uploadPieces/piecedSource), without a browser and without the service: the service is a `fetch` in memory that understands the
 * routes of Library.Cogita.cs / Library.Media.cs (one envelope, pieces, finish, Range, the public sealed copy, delete, the quota).
 *
 *   limits      one function for every file: audio/video up to 500 MB in pieces, everything else one envelope up to 50 MB
 *   120 MB      uploaded in pieces (120 × 1 MiB + head, finish), the ref keeps pieced/piece/pieces; played through the service
 *               worker (bundled as in vite.config.ts) and jumped into at 100 MB — only the covering piece is fetched; released;
 *               a reader without an account plays it from the public sealed copy; published (opened piece by piece, sealed again
 *               under the other library's key, again in pieces); deleted (the row and the file go)
 *   60 MB PDF   refused before anything is sent; in a package it is "too large" with the 50 MB limit, the 120 MB recording is not
 *   JSON        export → import plan → import check keep pieced/piece/pieces
 *   refusals    libraryFull / diskFull from the service in the app's language
 *   2026-12-25  every recording in small pieces (Common goal, Library & Scriptorium package 1): the piece rule for 1 byte … 500 MB
 *               within the service's limits; a 3 MB recording in three 1 MiB pieces plays; a jump to its last minute fetches one
 *               piece; recordings stored before (one envelope, 4 MiB pieces) still play; a kept recording plays with the network off
 *
 *   node scripts/app-library-long-media-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'http://media.test';
const workspace = await mkdtemp(join(tmpdir(), 'app-long-media-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { LibraryStore } from '${app}library/libraryStore';
export { runPublish } from '${app}scriptorium/sermons/publishRun';
export * as FL from '${app}cogita/media/fileLimit';
export { releaseSource, keepFileOffline, fileOfflineState, dropFileOffline } from '${app}cogita/media/mediaStore';
export { readRange, MEDIA_PIECE, pieceFor, piecesFor, sealMedia, fileKeyFor } from '${app}cogita/media/mediaSeal';
export { spaceRefusal, gbText, uploadFile } from '${app}cogita/files';
export * as PK from '${app}scriptorium/sermons/package';
export { planScriptoriumImport, exportScriptorium } from '${app}scriptorium/scriptoriumJson';
export { checkImport } from '${app}importCheck/registry';
export { t } from '${app}core/i18n';
`);
await build({
  entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) }
});
const noI18n = { name: 'no-i18n', setup(b) { b.onResolve({ filter: /^\.\/i18n$/ }, () => ({ path: 'i18n', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const t = (k) => k;', loader: 'js' })); } };
const swBundle = await build({ entryPoints: [join(process.cwd(), 'src/mediaSw.ts')], bundle: true, write: false, format: 'iife', target: 'es2020', minify: true, plugins: [noI18n], logLevel: 'error' });
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'e.js')).href);
const { FL, PK } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };
const rejects = async (p) => { try { await p; return null; } catch (e) { return e; } };
const MB = 1024 * 1024;

/* -- The service in memory ------------------------------------------------------------------------------------------------- */
const LIB = '01a0f4c1-0000-7be5-bdfc-6f198a63ecea';
const PUB = '01a0f4c1-0000-7be5-bdfc-6f198a63ecfb';
const concat = (list) => { const out = new Uint8Array(list.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of list) { out.set(p, at); at += p.length; } return out; };
const server = { parts: new Map(), files: new Map(), requests: [], signedOut: false, quota: Infinity, diskFull: false, failNext: new Set(), offline: false };
const used = (lib) => [...server.files.values()].filter((f) => f.lib === lib).reduce((n, f) => n + f.bytes.length, 0);
const refuse = (lib, size) => server.diskFull ? Response.json({ error: 'dysk', code: 'diskFull' }, { status: 507 })
  : used(lib) + size > server.quota ? Response.json({ error: 'pełna', code: 'libraryFull', quota: server.quota, used: used(lib) }, { status: 429 }) : null;
const sendFile = (f, headers) => {
  const r = X.readRange(headers instanceof Headers ? headers.get('Range') : headers?.Range ?? null, f.bytes.length);
  if (r === null) return new Response(f.bytes, { status: 200, headers: { 'X-Epoch': String(f.epoch) } });
  server.requests.push(`range ${r.from}-${r.to}`);
  return new Response(f.bytes.slice(r.from, r.to + 1), { status: 206, headers: { 'X-Epoch': String(f.epoch), 'Content-Range': `bytes ${r.from}-${r.to}/${f.bytes.length}` } });
};
globalThis.fetch = async (url, init = {}) => {
  if (server.offline) throw new TypeError('network off');
  const u = new URL(String(url));
  const path = u.pathname;
  const method = init.method ?? 'GET';
  server.requests.push(`${method} ${path}`);
  const key = `${method} ${path.replace(/[0-9a-f-]{36}/g, 'ID')}`;
  if (server.failNext.delete(key)) throw new TypeError('network down');
  let m;
  if ((m = /\/workspace\/library\/([^/]+)\/media\/([^/]+)\/part\/(\d+)$/.exec(path)) && method === 'PUT') {
    const body = new Uint8Array(await new Response(init.body).arrayBuffer());
    const parts = [...server.parts.entries()].filter(([k]) => k.startsWith(`${m[2]}:`)).reduce((n, [, p]) => n + p.length, 0);
    const no = refuse(m[1], parts + body.length);
    if (no !== null) return no;
    server.parts.set(`${m[2]}:${m[3]}`, body);
    return Response.json({ part: Number(m[3]) });
  }
  if ((m = /\/workspace\/library\/([^/]+)\/media\/([^/]+)\/finish$/.exec(path)) && method === 'POST') {
    if (server.files.has(m[2])) return Response.json({ fileId: m[2], already: true });
    const count = Number(u.searchParams.get('parts'));
    const all = [];
    for (let n = 0; n < count; n++) { const p = server.parts.get(`${m[2]}:${n}`); if (p === undefined) return Response.json({ error: 'missing', missing: [n] }, { status: 409 }); all.push(p); }
    const bytes = concat(all);
    const no = refuse(m[1], bytes.length);
    if (no !== null) return no;
    server.files.set(m[2], { lib: m[1], bytes, epoch: Number(u.searchParams.get('epoch')), pieced: true });
    for (let n = 0; n < count; n++) server.parts.delete(`${m[2]}:${n}`);
    return Response.json({ fileId: m[2], size: bytes.length });
  }
  if ((m = /\/workspace\/library\/([^/]+)\/file\/([^/]+)$/.exec(path)) && method === 'PUT') {
    const bytes = new Uint8Array(await new Response(init.body).arrayBuffer());
    if (bytes.length > 50 * MB) return Response.json({ error: 'za duży' }, { status: 400 });
    const no = refuse(m[1], bytes.length);
    if (no !== null) return no;
    server.files.set(m[2], { lib: m[1], bytes, epoch: Number(u.searchParams.get('epoch')), pieced: false });
    return Response.json({ fileId: m[2], size: bytes.length });
  }
  if ((m = /\/workspace\/library\/([^/]+)\/file\/([^/]+)$/.exec(path)) && method === 'DELETE') {
    return Response.json({ fileId: m[2], deleted: server.files.delete(m[2]) });
  }
  if ((m = /\/workspace\/library\/([^/]+)\/file\/([^/]+)$/.exec(path)) && method === 'GET') {
    if (server.signedOut) return Response.json({ error: 'no session' }, { status: 401 });
    const f = server.files.get(m[2]);
    return f === undefined || f.lib !== m[1] ? new Response(null, { status: 404 }) : sendFile(f, init.headers);
  }
  if ((m = /\/library\/([^/]+)\/file\/([^/]+)\/sealed$/.exec(path)) && method === 'GET') {
    const f = server.files.get(m[2]);
    return f === undefined || f.lib !== m[1] ? new Response(null, { status: 404 }) : sendFile(f, init.headers);
  }
  return new Response(null, { status: 404 });
};

/* -- Stores with their keys (no account: the keys come as for a link) --------------------------------------------------------- */
const keyA = crypto.getRandomValues(new Uint8Array(32));
const keyB = crypto.getRandomValues(new Uint8Array(32));
function storeOf(libraryId, areaId, key, writes) {
  const s = new X.LibraryStore(null, { libraryId, areaId });
  s.useKeys(async (_area, epochs) => new Map(epochs.filter((e) => e === 2).map((e) => [e, key])));
  if (writes) s.writeKey = async () => ({ epoch: 2, key });
  s.loaded = true;
  return s;
}
const store = storeOf(LIB, 'area-a', keyA, true);
const pub = storeOf(PUB, 'area-b', keyB, true);
const reader = storeOf(LIB, 'area-a', keyA, false);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/* == 1. One function for every limit ======================================================================================== */
{
  const of = (name, type, size = 1) => ({ name, type, size });
  eq([FL.fileLimit(of('a.mp3', '')), FL.fileLimit(of('a.mp4', 'video/mp4')), FL.fileLimit(of('a.pdf', 'application/pdf')), FL.fileLimit(of('a.jpg', '')), FL.fileLimit(of('a.vtt', ''))],
    [500 * MB, 500 * MB, 50 * MB - 64, 50 * MB - 64, 50 * MB - 64], 'limits: audio/video 500 MB, pictures, PDFs and VTT 50 MB');
  eq([FL.goesPieced(of('a.mp3', '', 3 * MB)), FL.goesPieced(of('a.mp4', 'video/mp4', 40 * MB)), FL.goesPieced(of('a.mp3', '', 51 * MB)), FL.goesPieced(of('a.pdf', '', 51 * MB)), FL.goesPieced(of('a.vtt', '', 1000)), FL.goesPieced(of('a.mp3', '', 0))],
    [true, true, true, false, false, false], 'limits: every recording goes in pieces, whatever its size; everything else is one envelope');
  eq(FL.LIMITS_MB, { media: 500, whole: 50 }, 'limits: the numbers the hints name');
  eq(FL.limitMb(of('a.pdf', '')), 50, 'limits: the message names 50 MB for a PDF');
}

/* == 2. A 120 MB recording ================================================================================================== */
const SIZE = 120 * MB;
const audio = new Uint8Array(SIZE);
for (let i = 0; i < SIZE; i++) audio[i] = (i * 31 + (i >>> 12)) & 255;
const recording = new File([audio], 'kazanie-2024-12-06.mp3', { type: 'audio/mpeg' });
let ref;
{
  const progress = [];
  server.failNext.add('PUT /workspace/library/ID/media/ID/part/7');
  ref = await store.upload(recording, (d, all) => progress.push([d, all]));
  const puts = server.requests.filter((r) => r.startsWith('PUT') || r.startsWith('POST'));
  eq([ref.pieced, ref.pieces, ref.piece, ref.type, ref.mime, ref.library, ref.name], [true, 120, MB, 'audio', 'audio/mpeg', LIB, 'kazanie-2024-12-06.mp3'], '120 MB: a pieced ref in this library (120 pieces of 1 MiB)');
  ok(puts.filter((r) => /\/part\/\d+$/.test(r)).length === 122 && puts.at(-1).endsWith('/finish') && !puts.some((r) => /\/file\//.test(r)),
    '120 MB: head + 120 pieces (one retried after a network error) + finish, never one envelope');
  eq([progress[0], progress.at(-1)], [[0, SIZE], [SIZE, SIZE]], '120 MB: progress in bytes up to the size');
  ok(server.files.get(ref.file)?.pieced === true && server.files.get(ref.file).bytes.length > SIZE, '120 MB: one sealed file on the service');
  ok(X.FL.isPiecedRef(ref) && !X.FL.isPiecedRef({ file: 'x', type: 'audio' }), 'isPiecedRef tells the two kinds apart');
}

/* -- JSON: saving, export, import and the import check keep the pieced ref -------------------------------------------------- */
{
  const delivery = { id: '01a0f4c1-0000-7be5-bdfc-6f198a63ed01', kind: 'delivery', key: 'roraty/2024-12-06', data: { date: '2024-12-06', recordings: [{ id: 'r1', label: 'Dyktafon', file: ref }] }, libraryId: LIB, updatedAt: '2026-12-01T10:00:00Z' };
  const exported = X.exportScriptorium('Archiwum', [delivery]);
  const shown = JSON.parse(JSON.stringify(exported)).entries.find((e) => e.kind === 'delivery').data.recordings[0].file;
  eq([shown.pieced, shown.piece, shown.pieces], [true, MB, 120], 'export: pieced, piece, pieces are written');
  const base = { get: () => undefined, byKey: () => undefined, own: () => undefined, ownByKey: () => undefined, all: () => [], ofKind: () => [], libraryId: LIB };
  const plan = X.planScriptoriumImport(JSON.parse(JSON.stringify(exported)), base);
  ok(!('error' in plan), `import: the exported document plans (${'error' in plan ? plan.error : ''})`);
  const back = plan.drafts.find((d) => d.kind === 'delivery')?.data.recordings?.[0]?.file;
  eq([back?.file, back?.pieced, back?.piece, back?.pieces], [ref.file, true, MB, 120], 'import: the plan keeps pieced, piece, pieces');
  const bad = JSON.parse(JSON.stringify(exported));
  bad.entries.find((e) => e.kind === 'delivery').data.recordings[0].file.pieces = 'many';
  const badBack = X.planScriptoriumImport(bad, base).drafts.find((d) => d.kind === 'delivery').data.recordings[0].file;
  ok(badBack.pieced === undefined && badBack.file === ref.file, 'import: a broken piece count drops the pieced marks, never invents them');
  const checked = await X.checkImport('scriptorium', JSON.parse(JSON.stringify(exported)));
  ok(checked.ok === true, 'import check: a document with a pieced recording passes');
}

/* -- Played and jumped in, through the service worker --------------------------------------------------------------------------- */
const swHandlers = {};
const swAsked = [];
{
  const page = { id: 'page', postMessage: (msg, [port]) => { swAsked.push(msg.type); port.postMessage({ reg: null }); } };
  globalThis.self = {
    registration: { scope: 'http://app.test/' },
    clients: { get: async (id) => (id === 'page' ? page : undefined), matchAll: async () => [page], claim: async () => undefined },
    skipWaiting: async () => undefined,
    addEventListener: (type, fn) => { swHandlers[type] = fn; }
  };
  new Function(swBundle.outputFiles[0].text)();
  const controller = { postMessage: (data, ports) => { swAsked.push(data.type); swHandlers.message({ data, ports }); } };
  Object.defineProperty(globalThis, 'navigator', { value: { serviceWorker: { controller, ready: Promise.resolve(), register: async () => ({}), addEventListener: () => undefined } }, configurable: true });
  globalThis.window = { isSecureContext: true };
  globalThis.document = { baseURI: 'http://app.test/' };
}
const viaWorker = async (url, range) => {
  let answered = null;
  swHandlers.fetch({ request: new Request(url, { headers: range === null ? {} : { Range: range } }), clientId: 'page', respondWith: (p) => { answered = p; } });
  if (answered === null) return null;
  const r = await answered;
  return { status: r.status, body: new Uint8Array(await r.arrayBuffer()), range: r.headers.get('Content-Range') };
};
/* A reader without an account first (the head, once opened, is kept for the tab). */
{
  server.signedOut = true;
  const url = await reader.openFile(ref);
  const at = 77 * MB;
  const r = await viaWorker(url, `bytes=${at}-${at + 63}`);
  ok(r.status === 206 && same(r.body, audio.subarray(at, at + 64)), 'reader without an account: plays and jumps from the public sealed copy');
  ok(server.requests.some((x) => /\/library\/[^/]+\/file\/[^/]+\/sealed$/.test(x)), 'reader without an account: the public sealed route was used');
  X.releaseSource(url);
  server.signedOut = false;
}

{
  const url = await store.openFile(ref);
  ok(typeof url === 'string' && url.startsWith('http://app.test/media-stream/'), 'play: the recording plays from a stream of the service worker');
  server.requests.length = 0;
  const at = 100 * MB + 12345;
  const jump = await viaWorker(url, `bytes=${at}-${at + 999}`);
  eq([jump.status, jump.range, same(jump.body, audio.subarray(at, at + 1000))], [206, `bytes ${at}-${at + 999}/${SIZE}`, true], 'jump: exactly the bytes at 100 MB');
  eq(server.requests.filter((r) => r.startsWith('range')).length, 1, 'jump: only the one covering piece is fetched');
  const start = await viaWorker(url, 'bytes=0-15');
  ok(start.status === 206 && same(start.body, audio.subarray(0, 16)), 'play: the start of the recording');
  X.releaseSource(url);
  await new Promise((r) => setTimeout(r, 20));
  ok(swAsked.includes('media-release'), 'release: the stream is released when the player closes');
  const gone = await viaWorker(url, 'bytes=0-15');
  ok(gone.status === 404, 'release: a released stream plays no more');
}
/* -- Published: opened piece by piece, sealed again under the public library's key, in pieces ----------------------------------- */
let copy;
{
  /* probeMedia would measure with a <audio> element; in this check there is none. */
  const doc = globalThis.document;
  delete globalThis.document;
  const saved = [];
  pub.saveAll = async (inputs) => { saved.push(...inputs); };
  const plan = { drafts: [{ id: null, of: 'text', source: 't1', title: 'Kazanie', date: '2024-12-06', content: { text: { id: 't1', kind: 'text', data: { title: 'Kazanie' } }, deliveries: [] }, files: [ref] }], uploads: [ref], remove: [] };
  await X.runPublish(plan, store, pub, new Map());
  globalThis.document = doc;
  copy = saved[0]?.data.files?.[0]?.file;
  ok(copy !== undefined && copy.file !== ref.file && copy.library === PUB && copy.pieced === true && copy.pieces === 120, 'publish: the public copy is its own file in pieces in the public library');
  const blob = await pub.fileBlob(copy);
  ok(blob !== null && same(new Uint8Array(await blob.arrayBuffer()), audio), 'publish: the copy opens with the public key to the same bytes');
  ok((await store.fileBlob({ ...copy, library: undefined })) === null, 'publish: the copy does not open with the private key');
}

/* -- Deleted ------------------------------------------------------------------------------------------------------------------ */
{
  await store.removeFiles([ref]);
  await pub.removeFiles([copy]);
  ok(!server.files.has(ref.file) && !server.files.has(copy.file), 'delete: both files are gone from the service');
}

/* == 3. A 60 MB PDF is refused ================================================================================================ */
{
  delete globalThis.document;
  server.requests.length = 0;
  const pdf = new File([new Uint8Array(60 * MB)], 'oryginal.pdf', { type: 'application/pdf' });
  const e = await rejects(store.upload(pdf));
  eq(e?.message, X.t('cogitaData.files.tooBig', { mb: 50 }), '60 MB PDF: refused with the 50 MB limit');
  eq(server.requests.length, 0, '60 MB PDF: nothing was sent');
  const small = await store.upload(new File([new Uint8Array(2 * MB)], 'karta.pdf', { type: 'application/pdf' }));
  ok(small.pieced === undefined && server.files.get(small.file)?.pieced === false, 'a small PDF is still one envelope');
  const pack = PK.preparePackage({
    format: 'recreatio/scriptorium', version: 1, entries: [
      { kind: 'text', key: 't', data: { title: 'Kazanie', materials: [{ kind: 'file', label: 'Oryginał', package: 'oryginal.pdf' }] } },
      { kind: 'delivery', key: 'd', data: { texts: ['@t'], date: '2024-12-06', recordings: [{ label: 'Dyktafon', package: 'kazanie.mp3' }] } }
    ]
  }, [{ path: 'oryginal.pdf', size: 60 * MB }, { path: 'kazanie.mp3', size: 120 * MB }]);
  eq(pack.report.tooBig.map((s) => [s.path, s.limit]), [['oryginal.pdf', 50 * MB - 64]], 'package: the 60 MB PDF is too large, with its 50 MB limit');
  eq(pack.report.upload.map((s) => s.path), ['kazanie.mp3'], 'package: the 120 MB recording is uploaded');
}

/* == 4. The service says no: library full, disk full — in the app's language ===================================================== */
{
  server.quota = 10 * 1024 * MB;
  server.files.set('ballast', { lib: LIB, bytes: { length: server.quota - used(LIB) - 10 }, epoch: 2 });
  const expected = X.t('cogitaData.files.libraryFull', { quota: X.gbText(server.quota), used: X.gbText(used(LIB)) });
  const full = await rejects(store.upload(new File([new Uint8Array(1000)], 'a.jpg', { type: 'image/jpeg' })));
  eq(full?.message, expected, 'library full: the message names the real limit (10 GB) in the app\'s language');
  ok(/10/.test(expected) && full?.message !== 'pełna', 'library full: not the service\'s Polish text');
  const long = await rejects(store.upload(new File([new Uint8Array(60 * MB)], 'b.mp3', { type: 'audio/mpeg' })));
  eq(long?.message, expected, 'library full: also for a recording in pieces');
  server.files.delete('ballast');
  server.quota = Infinity;
  server.diskFull = true;
  const disk = await rejects(store.upload(new File([new Uint8Array(1000)], 'c.jpg', { type: 'image/jpeg' })));
  eq(disk?.message, X.t('cogitaData.files.diskFull'), 'disk full: its own message');
  server.diskFull = false;
}

/* == 5. Every recording in small pieces (2026-12-25) ============================================================================ */
{
  const MAX_PART = 8 * MB + 64 * 1024;
  eq([X.pieceFor(3 * MB), X.pieceFor(9 * MB), X.pieceFor(50 * MB), X.pieceFor(200 * MB), X.pieceFor(500 * MB)], [MB, MB, MB, 1114112, 2686976],
    'piece rule: 1 MiB up to 199 MiB, then size ÷ 199 rounded up to 64 KiB (500 MB: 2.56 MiB)');
  eq([X.piecesFor(3 * MB), X.piecesFor(500 * MB)], [3, 196], 'piece rule: 3 MB in three pieces, 500 MB in 196');
  let worst = null;
  for (let size = 1; size <= 500 * MB; size += 3 * MB + 76543) {
    const piece = X.pieceFor(size);
    const pieces = X.piecesFor(size);
    if (!(pieces <= 199 && piece >= 65536 && piece <= 16 * MB && piece % 65536 === 0 && piece + 48 <= MAX_PART && (pieces - 1) * piece < size)) { worst = size; break; }
  }
  ok(worst === null && X.piecesFor(500 * MB) + 1 <= 200, `piece rule: every size up to 500 MB keeps within the service (head + at most 199 parts of at most 8 MiB)${worst === null ? '' : ` — fails at ${worst}`}`);
}

const keyOfA = async (epoch) => (epoch === 2 ? keyA : undefined);
const SMALL = 3 * MB;
const smallAudio = new Uint8Array(SMALL);
for (let i = 0; i < SMALL; i++) smallAudio[i] = (i * 7 + (i >>> 9)) & 255;
let small;
{
  delete globalThis.document;
  server.requests.length = 0;
  small = await store.upload(new File([smallAudio], 'krotkie-wyjasnienie.mp3', { type: 'audio/mpeg' }));
  const parts = server.requests.filter((r) => /\/part\/\d+$/.test(r)).length;
  eq([small.pieced, small.piece, small.pieces, parts, server.requests.some((r) => /\/file\//.test(r))], [true, MB, 3, 4, false], '3 MB: three pieces of 1 MiB and a head, never one envelope');
  globalThis.document = { baseURI: 'http://app.test/' };
  const url = await store.openFile(small);
  server.requests.length = 0;
  const first = await viaWorker(url, 'bytes=0-1023');
  eq([first.status, same(first.body, smallAudio.subarray(0, 1024)), server.requests.filter((r) => r.startsWith('range')).length], [206, true, 1], '3 MB: plays after its first piece');
  server.requests.length = 0;
  const lastMinute = SMALL - 480 * 1024;
  const jump = await viaWorker(url, `bytes=${lastMinute}-${lastMinute + 999}`);
  eq([jump.status, same(jump.body, smallAudio.subarray(lastMinute, lastMinute + 1000)), server.requests.filter((r) => r.startsWith('range')).length], [206, true, 1],
    '3 MB: a jump to the last minute fetches exactly one piece');
  X.releaseSource(url);
}

/* -- Stored before: one envelope, and pieces of 4 MiB ---------------------------------------------------------------------------- */
{
  const { resolveObjectURL } = await import('node:buffer');
  delete globalThis.document;
  const old = await X.uploadFile(LIB, { epoch: 2, key: keyA }, new File([smallAudio], 'stare.mp3', { type: 'audio/mpeg' }));
  ok(old.pieced === undefined && server.files.get(old.file)?.pieced === false, 'stored before: a recording in one envelope (as before 25 December)');
  globalThis.document = { baseURI: 'http://app.test/' };
  const url = await store.openFile(old);
  const blob = typeof url === 'string' && url.startsWith('blob:') ? resolveObjectURL(url) : undefined;
  ok(blob !== undefined && same(new Uint8Array(await blob.arrayBuffer()), smallAudio), 'stored before: one envelope still plays');

  const OLD = 9 * MB + 321;
  const oldBytes = new Uint8Array(OLD);
  for (let i = 0; i < OLD; i++) oldBytes[i] = (i * 13 + (i >>> 11)) & 255;
  const fileId = '01a0f4c1-0000-7be5-bdfc-6f198a63ee11';
  const sealed = await X.sealMedia(await X.fileKeyFor(keyA, fileId), { name: 'stare-4mib.mp3', type: 'audio/mpeg', size: OLD, duration: null }, oldBytes, 4 * MB);
  server.files.set(fileId, { lib: LIB, bytes: sealed, epoch: 2, pieced: true });
  const oldRef = { file: fileId, type: 'audio', mime: 'audio/mpeg', name: 'stare-4mib.mp3', library: LIB, pieced: true, piece: 4 * MB, pieces: 3 };
  const playing = await store.openFile(oldRef);
  const at = 8 * MB + 99;
  const r = await viaWorker(playing, `bytes=${at}-${at + 4095}`);
  ok(r.status === 206 && same(r.body, oldBytes.subarray(at, at + 4096)), 'stored before: a recording in 4 MiB pieces still plays and jumps');
  X.releaseSource(playing);
}

/* -- Kept on this device, then played with the network off --------------------------------------------------------------------- */
{
  const named = new Map();
  const cacheOf = (name) => {
    if (!named.has(name)) {
      const m = new Map();
      named.set(name, {
        match: async (u) => { const r = m.get(String(u)); return r === undefined ? undefined : new Response(r.body.slice(), { headers: r.headers }); },
        put: async (u, res) => { m.set(String(u), { body: new Uint8Array(await res.arrayBuffer()), headers: Object.fromEntries(res.headers) }); },
        delete: async (u) => m.delete(String(u)),
        keys: async () => [...m.keys()].map((u) => new Request(u))
      });
    }
    return named.get(name);
  };
  globalThis.caches = { open: async (name) => cacheOf(name), keys: async () => [...named.keys()], delete: async (name) => named.delete(name) };
  const local = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => local.set(k, String(v)), removeItem: (k) => local.delete(k) }, configurable: true });

  eq(await store.keepFileHere(small), false, 'keep: a store without an account keeps nothing on the device');
  const kept = await X.keepFileOffline(LIB, small, keyOfA, { asked: true });
  eq([kept, await X.fileOfflineState(LIB, small)], [true, { kept: 4, total: 4 }], 'keep: the head and all three pieces lie on the device, sealed');
  server.offline = true;
  const url = await store.openFile(small);
  const all = await viaWorker(url, `bytes=0-${SMALL - 1}`);
  ok(all !== null && all.status === 206 && same(all.body, smallAudio), 'keep: a kept recording plays from start to end with the network off');
  X.releaseSource(url);
  server.offline = false;
  await X.dropFileOffline(LIB, small);
  eq(await X.fileOfflineState(LIB, small), { kept: 0, total: 4 }, 'keep: dropped, nothing of it stays on the device');
  delete globalThis.caches;
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-library-long-media-check: ${checks} passed`);
