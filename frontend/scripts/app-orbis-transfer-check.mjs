/**
 * 2026-12-29 — TAKING AN EARLIER WORLD INTO ORBIS (`orbis/transfer/`), with an invented earlier world that has every hard case
 * (`fixtures/orbis-earlier-world.json`). It is built by the app's own import, sealed for real and kept by a made-up service in the memory;
 * the page reads it the same way (`openAside`). Nothing real is ever asked.
 *
 *   1  the trial: what comes along, what stays, what to look at — and not one change at the service
 *   2  the documents: accepted by the import, the needs and proofs without circles, marks on every proposal, no invented loss
 *   3  the real step: a new world, the mapping whole, the pictures the same bytes, every question still takes its right answer
 *   4  interrupted at every change, refused at every change, without an answer at the end
 *   5  again: found, compared, `movedTo`, connected after an import by hand
 *   6  taken back: what would be lost, refused while another world lies on it, then gone
 *   7  the earlier world, byte for byte
 *   8  the quiet line: 30 layers are asked once and remembered; later only what is new; old addresses lead to the new towers
 *   9  no answer changes: every question of every example under templates/cogita and of a world full of signs, old card against new card
 *  10  what is named instead of dropped: marks of a question, long lists, questions of towers that stay
 *  11  two tabs at once, with and without locks; a note belongs to one account
 *  12  a world made by hand is only connected, and only separated again
 *
 *   node scripts/app-orbis-transfer-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-transfer-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
const fixture = JSON.parse(await readFile(new URL('./fixtures/orbis-earlier-world.json', import.meta.url), 'utf8'));
const API = 'http://orbis.test';
const clone = (x) => structuredClone(x);

let failed = 0, passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; }
  failed += 1;
  console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 1500)}\n  want ${JSON.stringify(want)?.slice(0, 1500)}`);
};

/* -- The browser ---------------------------------------------------------------------------------------------------- */
const local = new Map();
globalThis.localStorage = {
  getItem: (k) => local.get(k) ?? null, setItem: (k, v) => { local.set(k, String(v)); }, removeItem: (k) => { local.delete(k); },
  key: (i) => [...local.keys()][i] ?? null, get length() { return local.size; }, clear: () => local.clear()
};
globalThis.BroadcastChannel = undefined;
/* The locks of the transfer are the check's own, so that a tab can be closed (`tabClosed`); every other lock is the real one. */
const realLocks = globalThis.navigator.locks, heldLocks = new Set();
let locksThere = true;
const LOCK = 'recreatio.orbis.transfer';
const locks = {
  async request(name, options, run) {
    if (!name.startsWith(LOCK)) return realLocks.request(name, options, run);
    if (heldLocks.has(name)) { if (options.ifAvailable) return run(null); throw new Error('this would wait'); }
    heldLocks.add(name);
    try { return await run({ name }); } finally { heldLocks.delete(name); }
  },
  query: async () => ({ held: [...heldLocks].map((name) => ({ name })), pending: [] })
};
Object.defineProperty(globalThis.navigator, 'locks', { configurable: true, get: () => (locksThere ? locks : undefined) });
const tabClosed = () => heldLocks.clear();

const idb = `
const disk = (globalThis.__disk ??= new Map());
const at = (s, key) => s + '|' + key;
export const STORES = ['library', 'outbox', 'progress', 'offline'];
export const COPY_STORES = ['copies', 'copyIndex', 'files'];
export const idbGet = async (s, key) => (disk.has(at(s, key)) ? structuredClone(disk.get(at(s, key))) : null);
export async function idbPut(s, key, value) { disk.set(at(s, key), structuredClone(value)); return true; }
export async function idbUpdate(s, key, change) { const had = disk.get(at(s, key)), value = change(had === undefined ? null : structuredClone(had)); if (value === undefined) disk.delete(at(s, key)); else disk.set(at(s, key), structuredClone(value)); return true; }
export async function idbDelete(s, key) { disk.delete(at(s, key)); }
export async function idbKeys(s, prefix = '') { return [...disk.keys()].filter((k) => k.startsWith(at(s, prefix))).map((k) => k.slice(s.length + 1)); }
export async function idbClear(s) { for (const k of [...disk.keys()]) if (k.startsWith(s + '|')) disk.delete(k); }
export async function idbForget(...all) { for (const s of all) await idbClear(s); }
`;
await writeFile(join(workspace, 'idb.js'), idb);
const entry = join(workspace, 'entry.ts');
await writeFile(entry, `
export * from '${app}orbis/transfer/keep';
export { descendantsOf } from '${app}orbis/transfer/memory';
export { knowWho, signInWithKey } from '${app}core/session';
export { openCopies } from '${app}core/copies';
export { loadLibraries, orbisRows } from '${app}library/library';
export { readEarlier } from '${app}orbis/transfer/read';
export { askOf, compare, draft, unknownLoss } from '${app}orbis/transfer/map';
export { promptFor, reportText } from '${app}orbis/transfer/report';
export { openAside } from '${app}cogita/worlds';
export { memoryBase } from '${app}cogita/memoryBase';
export { checkCard } from '${app}cogita/cards';
export { questionCard } from '${app}cogita/cards';
export { cardOf, faultsOf } from '${app}orbis/questions/card';
export { faultText } from '${app}orbis/store/faults';
export { createLayer, openLayer, myLayers } from '${app}orbis/store/layer';
export { Contents, openStack } from '${app}orbis/store/openStack';
export { planState } from '${app}orbis/store/planState';
export { commit } from '${app}orbis/store/save';
export { plan } from '${app}orbis/import/plan';
export { openFileBytes, putFileBytes } from '${app}cogita/files';
export { Ring, heldEpochAad } from '${app}core/keys';
export { aad, Field, newWrapPair, seal, toBase64Url } from '${app}core/crypto';
export { sealEntry } from '${app}library/library';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error',
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) },
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /[\\/]idb$/ }, () => ({ path: join(workspace, 'idb.js') }));
  } }]
});
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

/* -- The service --------------------------------------------------------------------------------------------------------- */
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const iso = (ms) => new Date(ms).toISOString();
const service = { clock: Date.now() - 1e8, libraries: new Map(), changes: 0, hook: null, answers: [], now() { return this.clock += 5; } };
const AREA = randomUUID(), OTHER = randomUUID();
const areaKeys = new Map([[AREA, crypto.getRandomValues(new Uint8Array(32))], [OTHER, crypto.getRandomValues(new Uint8Array(32))]]);
const roleKey = new Uint8Array(32).fill(7);
const ring = M.Ring.ofRoles([{ role: { id: 'role-anna' }, key: roleKey }]);

async function answer(url, method, init) {
  const parts = url.pathname.split('/').filter(Boolean);
  const rowOf = (l) => ({ libraryId: l.id, areaId: l.area, kind: l.kind, nameSealed: l.nameSealed, epoch: l.epoch, entries: [...l.entries.values()].filter((e) => e.deletedAt === null).length, writes: l.writes !== false, updatedAt: iso(Math.max(l.at ?? 0, ...[...l.entries.values()].map((e) => e.at))) });
  if (url.pathname === '/auth/login') return json(service.account);
  if (url.pathname === '/workspace/library/features') return json({ orbis: true });
  if (url.pathname === '/workspace/libraries') {
    if (method === 'GET') return json({ libraries: [...service.libraries.values()].map(rowOf) });
    const b = JSON.parse(init.body);
    service.libraries.set(b.libraryId, { id: b.libraryId, area: b.areaId, kind: b.kind, nameSealed: b.nameSealed, epoch: b.epoch, at: service.now(), entries: new Map(), files: new Map(), staged: new Map() });
    return json({ ok: true });
  }
  if (parts[1] === 'area' && parts[3] === 'keys') return json({ keys: [{ epoch: 1, roleId: 'role-anna', sealedBlob: '', sealedHeld: M.toBase64Url(await M.seal(roleKey, M.heldEpochAad(parts[2], 1), areaKeys.get(parts[2]))) }] });
  if (url.pathname === '/workspace/learn/batches') return json({ now: iso(service.now()), forArea: false, more: false, next: null, batches: [] });
  const l = parts[1] === 'library' ? service.libraries.get(parts[2]) : undefined;
  if (l === undefined) return json({ error: 'no' }, 404);
  if (method === 'GET' && parts[3] === 'entries') {
    const ids = url.searchParams.get('ids')?.split(','), kinds = url.searchParams.get('kinds')?.split(','), since = url.searchParams.get('since');
    const rows = [...l.entries.values()].filter((e) => (ids === undefined ? since === null || e.at >= Date.parse(since) - 2000 : ids.includes(e.entryId)) && (since !== null || e.deletedAt === null) && (kinds === undefined || kinds.includes(e.kind)));
    return json({ now: iso(service.now()), next: null, entries: rows.map(({ at, ...e }) => ({ ...e, updatedAt: iso(at) })) });
  }
  if (method === 'GET' && parts[3] === 'files') return json({ total: 0, quota: 1, files: [...l.files].map(([fileId, f]) => ({ fileId, createdAt: iso(f.at), size: f.bytes.length })) });
  if (method === 'GET') { const f = l.files.get(parts[4]); return f === undefined ? json({ error: 'no' }, 404) : new Response(f.bytes, { status: 200, headers: { 'X-Epoch': String(f.epoch) } }); }
  if (method === 'DELETE' && parts.length === 3) { service.libraries.delete(l.id); return json({ deleted: true }); }
  if (method === 'PUT') { l.files.set(parts[4], { bytes: new Uint8Array(await init.body.arrayBuffer()), epoch: Number(url.searchParams.get('epoch')), at: service.now() }); return json({ ok: true }); }
  if (method === 'DELETE') { l.files.delete(parts[4]); return json({ deleted: true }); }
  if (url.pathname.endsWith('/files/remove')) return json({ deleted: JSON.parse(init.body).ids.filter((id) => l.files.delete(id)).length });
  if (parts[4] === 'save') {
    const b = JSON.parse(init.body);
    if (parts[5] === 'stage') { const token = b.token ?? randomUUID(); l.staged.set(token, [...(l.staged.get(token) ?? []), b]); return json({ token }); }
    const all = b.stage === undefined ? [b] : l.staged.get(b.stage);
    const entries = all.flatMap((x) => x.entries), remove = all.flatMap((x) => x.remove ?? []);
    if (entries.some((e) => (l.entries.get(e.entryId)?.version ?? 0) !== e.version)) return json({ error: 'stale', verdict: 'stale' }, 409);
    const at = service.now();
    for (const e of entries) l.entries.set(e.entryId, { entryId: e.entryId, kind: e.kind, epoch: e.epoch, sealed: e.sealed, version: e.version + 1, createdAt: iso(at), at, deletedAt: null, publishedAt: null, publishedAs: null });
    for (const r of remove) l.entries.set(r.entryId, { ...l.entries.get(r.entryId), sealed: null, version: r.version + 1, at, deletedAt: iso(at) });
    return json({ saved: entries.length, entries: entries.map((e) => ({ entryId: e.entryId, version: e.version + 1, updatedAt: iso(at) })), removed: [] });
  }
  return json({ error: `unknown ${method} ${url.pathname}` }, 404);
}
const asked = [], gets = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  if (url.protocol === 'blob:') return realFetch(input, init);
  if (url.origin !== API) throw new Error(`refused: ${url.href}`);
  const method = init.method ?? 'GET';
  if (method === 'GET') { gets.push(url.pathname); return service.asking?.(url) ?? answer(url, method, init); }
  service.changes += 1;
  asked.push(`${method} ${url.pathname}`);
  /* `hook` answers a change instead of the service: before it (nothing arrives), or after (it arrived, the answer is lost). */
  const said = await service.hook?.(method, url, 'before');
  if (said !== undefined && said !== null) return said;
  const done = await answer(url, method, init);
  const lost = await service.hook?.(method, url, 'after');
  return lost ?? done;
};

/* -- The earlier world, sealed ----------------------------------------------------------------------------------------------- */
const OLD = randomUUID();
const PNG = Uint8Array.from({ length: 5000 }, (_, i) => (i * 31) % 251);
const BREATH = '44444444-4444-4444-8444-444444444444', DROP = '11111111-1111-4111-8111-111111111111', MUD = '22222222-2222-4222-8222-222222222222';
const put = async (doc) => {
  const made = await M.memoryBase(doc, { libraryId: OLD, areaId: AREA });
  if (made.error !== undefined) throw new Error(made.error);
  const had = service.libraries.get(OLD);
  const at = service.now();
  const entries = new Map();
  /* The same ids as before by their lasting names, so that a second state is the same world, changed. */
  for (const e of made.lib.store.all()) entries.set(e.id, { entryId: e.id, kind: e.kind, epoch: 1, sealed: await M.sealEntry(areaKeys.get(AREA), { v: 1, id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: e.data }), version: 1, createdAt: iso(at), at, deletedAt: null, publishedAt: null, publishedAs: null });
  service.libraries.set(OLD, { id: OLD, area: AREA, kind: 'knowledge', nameSealed: had?.nameSealed ?? '', epoch: 1, entries, files: had?.files ?? new Map(), staged: new Map() });
  return made;
};
const made = await put(fixture);
await M.putFileBytes(OLD, { epoch: 1, key: areaKeys.get(AREA) }, BREATH, PNG);
/** Everything the service holds, as text. */
const stateOf = (l) => JSON.stringify([[...l.entries.values()], [...l.files].map(([id, f]) => [id, Buffer.from(f.bytes).toString('base64')])]);
const oldBytes = stateOf(service.libraries.get(OLD));

try {
  /* == 1. The trial ============================================================================================================ */
  const before = service.changes;
  const open = async () => { const got = await M.openAside({ ring }, OLD); return { lib: got.lib, world: await M.readEarlier(got.lib, 'Water in the valley') }; };
  const { lib, world } = await open();
  const frozen = JSON.stringify(world);
  const whole = M.draft(world);
  const draft = M.draft(world, { onlyComplete: true });
  const trialWhole = await M.trial(whole), trial = await M.trial(draft);
  if (process.env.SHOW) { console.log(M.reportText(whole)); console.log(M.reportText(draft)); console.log(JSON.stringify(draft.documents, null, 1)); console.log(trialWhole.errors, trial.errors, trial.warnings); }
  check('the trial changes nothing at the service', service.changes - before, 0);
  check('the draft leaves what was read as it is, and is the same every time', [JSON.stringify(world) === frozen, JSON.stringify(M.draft(world)) === JSON.stringify(whole)], [true, true]);

  const line = (report, where, code) => report[where].find((l) => l.code === code);
  const count = (report, where) => Object.fromEntries(report[where].map((l) => [l.code, l.count]));
  check('blocks: named by tower', [line(whole.report, 'blocks', 'noSlides').details.map((d) => d.what), line(whole.report, 'blocks', 'noQuestions').details.map((d) => d.what)], [['Harbours'], ['Deltas']]);
  check('the import refuses the whole draft for the same two towers', trialWhole.errors.length > 0 && trialWhole.errors.every((e) => /delta|harbour/.test(e.thing)));
  check('only complete towers: nothing is refused', [trial.errors.map((e) => `${e.code} ${e.path}`), draft.report.blocks], [[], []]);
  check('what comes along, in counts', count(draft.report, 'goes'), { regions: 4, towers: 6, entrances: 7, groups: 11, questions: 15, slides: 9, drawings: 1, pictures: 3, bridges: 1 });
  const stays = count(draft.report, 'stays');
  check('what stays has a reason of its own', Object.fromEntries(['towers', 'questions', 'boundQuestions', 'questionsWithoutTower', 'media', 'lessonPaths', 'stories', 'laboratories', 'lessons', 'help', 'slides'].map((k) => [k, stays[k]])),
    { towers: 2, questions: 2, boundQuestions: 3, questionsWithoutTower: 1, media: 1, lessonPaths: 1, stories: 1, laboratories: 1, lessons: 1, help: 2, slides: 1 });
  const decide = count(draft.report, 'decide');
  check('what to look at', Object.fromEntries(['circles', 'coverCircles', 'severalRegions', 'severalTowers', 'covers', 'mistakes', 'explanations', 'slidesFromExplanations', 'slidesFromText', 'worded', 'unresolved', 'audience', 'viewpoint'].map((k) => [k, decide[k]])),
    { circles: 1, coverCircles: 1, severalRegions: 1, severalTowers: 1, covers: 4, mistakes: 2, explanations: 1, slidesFromExplanations: 1, slidesFromText: 2, worded: 1, unresolved: 1, audience: 1, viewpoint: 1 });
  check('several regions: the first is taken, the other named', line(draft.report, 'decide', 'severalRegions').details.map((d) => [d.what, d.why.includes('Under the grass'), d.why.includes('Down to the sea')]), [['Springs', true, true]]);
  check('definitions are named for a Lexicon, not moved', [draft.report.lexicon.map((d) => d.what), JSON.stringify(draft.documents).includes('All the land whose water')], [['Basin'], false]);
  const text = M.reportText(draft), prompt = M.promptFor(draft);
  check('report and task for an AI are words, no keys', [/orbisTransfer\./.test(text + prompt), text.includes('Water in the valley'), prompt.includes('"collection": "valley-water"')], [false, true, true]);

  /* == 2. The documents ============================================================================================================== */
  const towers = draft.documents.flatMap((d) => d.towers ?? []);
  const tower = (name) => towers.find((x) => x.name === name);
  const questions = towers.flatMap((x) => x.questions.map((q) => ({ ...q, tower: x.name })));
  const question = (name) => questions.find((q) => q.name === name);
  check('two ways: the common slide is the tower\'s, each entrance has its own', [tower('cloud').slides.length, tower('cloud').entrances.map((e) => e.slides?.length)], [1, [1, 1]]);
  const needsOf = (name) => tower(name).entrances[0].needs;
  check('needs: the circle is open now, and what stood on a tower that stays behind stands on what that one stood on', ['soil', 'spring', 'river', 'sea'].map(needsOf), [['spring'], [], ['spring', 'rain'], ['river']]);
  check('covers are marked as proposals wherever they stand', questions.filter((q) => (q.covers === undefined) !== (q['//covers'] === undefined)).map((q) => q.name), []);
  check('covers: 60 for what the author said it proves, 30 for what it only comes after', [question('cloud-many').covers, question('cloud-gap').covers], [{ 'rain/falling': 60 }, { 'rain/measuring': 30 }]);
  check('mistakes: only options with a sentence of their own, the loss at the rule for unknown mistakes', questions.filter((q) => q.mistakes !== undefined).map((q) => [q.name, q.mistakes.map((m) => [m.answer, Object.values(m.loses)])]),
    [['rain-one', [['It is cold', [100]], ['It is salty', [100]]]], ['cloud-many', [['Steam', [100]]]]]);
  check('the rule for unknown mistakes', [1, 2, 3, 4].map(M.unknownLoss), [100, 100, 67, 50]);
  check('links became words, and a reference that leads nowhere stays as it is written', [/\[\[[^\]]*\|@/.test(JSON.stringify(draft.documents)), tower('rain').slides[0].text.includes('the clouds'), tower('river').slides[0].text.includes('streams [@basin, p. 4].')], [false, true, true]);
  check('a wrong answer\'s help became the explanation where there was none', question('rain-true').ask.explanation.includes('salt stays in the sea'));
  check('mapping: every old thing has a new name', [Object.keys(draft.mapping.towers).length, Object.keys(draft.mapping.questions).length, Object.keys(draft.mapping.groups).length, Object.keys(draft.mapping.regions).length], [6, 15, 11, 4]);

  /* == 3. The real step ================================================================================================================ */
  const bytesOf = async (p) => {
    if (p.key === DROP) return PNG.slice(0, 77);
    const blob = await lib.store.fileBlob(p.ref);
    return blob === null ? null : new Uint8Array(await blob.arrayBuffer());
  };
  const run = (d = draft, over = {}) => M.transfer(ring, { draft: d, areaId: AREA, name: d.title, bytesOf, ...over });
  const steps = [];
  const first = await M.transfer(ring, { draft, areaId: AREA, name: draft.title, bytesOf }, (done, total) => steps.push([done, total]));
  if (!first.ok) throw new Error(first.message);
  const perRun = service.changes - before;
  check('progress counts the pictures and the saving', [steps[0], steps.at(-1)], [[0, 3], [3, 3]]);
  check('the pictures all came along', first.missing, []);
  const seen = async (library) => {
    const got = await M.openStack(ring, library);
    if ('fault' in got) return { fault: got.fault.code };
    const top = got.stack.top, contents = new M.Contents(got.stack), packed = [];
    for (const region of top.regions.keys()) { const { parts, faults } = await contents.packs(region); if (faults.length > 0) throw new Error(M.faultText(faults[0])); for (const p of parts) packed.push(...p.value.towers); }
    return { top, faults: got.stack.faults.map((f) => f.code), towers: packed, names: new Map([...top.skeleton.values()].flat().map((r) => [r.id, r.name])) };
  };
  const now = await seen(first.layer.library);
  check('the new world is whole, without a fault', [now.faults, now.towers.length, now.top.regions.size], [[], 6, 4]);
  const origin = await M.originOf(now.top);
  const lasting = new Set(now.towers.flatMap((x) => [x.id, ...x.groups.map((g) => `${x.id}#${g.n}`), ...x.questions.map((q) => `${x.id}?${q.n}`), ...[...x.slides, ...x.entrances.flatMap((e) => e.slides), ...x.bridges.flatMap((b) => b.slides)].map((s) => `${x.id}/${s.n}`)]));
  check('the mapping names the earlier collection and leads to things that exist', [origin.from === OLD, [...Object.values(origin.towers), ...Object.values(origin.groups), ...Object.values(origin.questions), ...Object.values(origin.slides).flat()].filter((id) => !lasting.has(id))], [true, []]);
  check('… and is complete', ['towers', 'groups', 'questions', 'slides'].map((k) => Object.keys(origin[k]).length === Object.keys(draft.mapping[k]).length), [true, true, true, true]);
  const ofRef = (ref) => [...world.towers, ...world.questions].find((x) => x.ref === ref.slice(1)).id;
  const stayedIds = [...world.towers, ...world.questions].map((x) => x.id).filter((id) => origin.towers[id] === undefined && origin.questions[id] === undefined);
  check('nothing stands in it about what stayed behind', [stayedIds.length > 5, stayedIds.filter((id) => JSON.stringify(origin).includes(id)), Object.keys(origin.refs).filter((r) => /harbour|delta|flash|tale/.test(r))], [true, [], []]);
  const foreign = { ...origin, towers: { ...origin.towers, [ofRef('@vw/t/rain')]: `${randomUUID()}:1` }, questions: { ...origin.questions, [ofRef('@vw/q/river-date')]: `${randomUUID()}:1?1` } };
  check('movedTo never leads into another layer than the one it was read from', [M.movedTo(foreign, ofRef('@vw/t/rain')), M.movedTo(foreign, '@vw/q/river-date'), M.movedTo(origin, ofRef('@vw/t/rain'))?.library], [null, null, first.layer.library]);
  const pictured = now.towers.flatMap((x) => [...x.slides, ...x.entrances.flatMap((e) => e.slides)]).filter((s) => s.image !== undefined);
  const newLib = service.libraries.get(first.layer.library);
  const opened = [];
  for (const s of pictured) opened.push((await M.openFileBytes(areaKeys.get(AREA), s.image.file, newLib.files.get(s.image.file).bytes))?.length);
  check('pictures: the same bytes under new ids, with their words', [opened.sort((a, b) => a - b), pictured.map((s) => s.image.alt).sort(), pictured.some((s) => [BREATH, DROP].includes(s.image.file))], [[77, 5000], ['A round drop', 'breath.png'], false]);
  check('nothing readable at the service', [...newLib.entries.values()].some((e) => /valley|orbis-origin.*from/i.test(e.sealed)) || [...newLib.files.values()].some((f) => Buffer.from(f.bytes).includes('rain')), false);

  const right = (card, ask) => {
    const a = card.answer;
    switch (a.form) {
      case 'text': return a.accepted[0];
      case 'gap': return a.gaps === undefined ? a.accepted[0] : a.gaps.map((g) => g.accepted?.[0] ?? g.choices[g.correct]);
      case 'number': return String(a.values[0]);
      case 'date': return a.values[0];
      case 'one': return a.correct;
      case 'many': return [...a.correct];
      case 'truefalse': return a.value;
      case 'order': case 'build': return [...a.items];
      case 'match': return a.pairs.map((p) => [...p]);
      case 'point': return { ...ask.place };
      case 'interactive': return { vars: { ...ask.solution } };
      default: return null;
    }
  };
  const forms = new Set(), wrong = [];
  for (const x of now.towers) for (const q of x.questions) for (const seed of ['a', 'b']) {
    const card = M.cardOf(q, seed, 'en');
    if (card === null) { wrong.push(`${q.name}: no card`); continue; }
    forms.add(card.answer.form);
    if (!M.checkCard(card, right(card, q.ask)).correct) wrong.push(`${q.name} (${card.answer.form}): ${JSON.stringify(card.answer).slice(0, 200)}`);
  }
  check('every question still takes its right answer', wrong, []);
  check('every form Orbis can ask was among them', [...forms].sort(), ['build', 'date', 'gap', 'interactive', 'many', 'match', 'number', 'one', 'order', 'point', 'text', 'truefalse']);
  check('the earlier world is as it was', stateOf(service.libraries.get(OLD)) === oldBytes);

  /* == 4. Interrupted and refused ======================================================================================================== */
  const worlds = async () => { const out = []; for (const row of await M.myLayers(ring)) { const o = await M.openLayer(ring, row.libraryId, { index: true }); if ('layer' in o) out.push(o.layer.library); } return out.sort(); };
  const only = [first.layer.library];
  const NEVER = new Promise(() => {});
  let stoppedAt = 0, visible = [];
  for (let n = 1; n <= perRun; n += 1) {
    /* The tab is closed before the n-th change: the promise never ends, and nothing after it arrives. */
    let left = n;
    const hit = new Promise((r) => { service.hook = (_m, _u, when) => { if (when === 'before' && (left -= 1) <= 0) { r(); return NEVER; } return undefined; }; });
    const race = await Promise.race([run().then(() => 'done'), hit.then(() => 'cut')]);
    await new Promise((r) => { setTimeout(r, 30); });
    service.hook = null;
    tabClosed();
    if (race === 'done') break;
    stoppedAt = n;
    if (JSON.stringify(await worlds()) !== JSON.stringify(only)) visible.push(n);
    if (n > 1 && M.interrupted(OLD) === null) visible.push(`no note ${n}`);
  }
  check('interrupted before each of its changes: no new world to be seen, and it is remembered', [stoppedAt, visible], [perRun, []]);
  const rest = service.libraries.size;
  await M.clearInterrupted(ring, OLD);
  check('the next attempt takes away what the last one left', [rest - service.libraries.size, M.interrupted(OLD)], [1, null]);
  for (const id of [...service.libraries.keys()]) if (id !== OLD && !only.includes(id)) service.libraries.delete(id);

  const refusedRuns = [];
  for (let n = 1; n <= perRun; n += 1) {
    let left = n;
    service.hook = (method, _u, when) => (when === 'before' && method !== 'DELETE' && (left -= 1) === 0 ? json({ error: 'said no' }, 403) : undefined);
    const got = await run();
    service.hook = null;
    if (got.ok) { refusedRuns.push(`${n}: saved, ${got.missing.length} missing`); service.libraries.delete(got.layer.library); } else if (!got.untouched || got.message === '') refusedRuns.push(`${n}: ${JSON.stringify(got)}`);
    if (service.libraries.size !== 2) refusedRuns.push(`${n}: ${service.libraries.size} collections`);
  }
  check('refused at any change, a picture too: it fails in words and nothing is left', refusedRuns, []);

  /* The save is refused, and then the service cannot say whether the empty collection is still there. */
  for (const status of [401, 500]) for (const at of ['list', 'entries', 'delete']) {
    let refused = false;
    service.hook = (method, url, when) => {
      if (when !== 'before') return undefined;
      if (url.pathname.endsWith('/save')) { refused = true; return json({ error: 'said no' }, 403); }
      return refused && at === 'delete' && method === 'DELETE' && !url.pathname.includes('/file/') ? json({ error: 'not now' }, status) : undefined;
    };
    service.asking = (url) => (refused && ((at === 'list' && url.pathname === '/workspace/libraries') || (at === 'entries' && url.pathname.endsWith('/entries'))) ? json({ error: 'not now' }, status) : undefined);
    const got = await run();
    service.hook = service.asking = null;
    const said = [got.ok, got.untouched, service.libraries.size, M.interrupted(OLD) !== null];
    tabClosed();
    await M.clearInterrupted(ring, OLD);
    check(`refused, and ${status} at ${at} when tidying up: it does not claim that nothing is left, and the next attempt takes it away`, [said, service.libraries.size, M.interrupted(OLD)], [[false, false, 3, true], 2, null]);
  }

  service.hook = (_m, url, when) => { if (when === 'after' && url.pathname.endsWith('/save')) throw new TypeError('lost'); return undefined; };
  const lost = await run();
  service.hook = null;
  check('saved, but the answer is lost: it says so and deletes nothing', [lost.ok || lost.untouched === false, (await worlds()).length], [true, 2]);
  await M.clearInterrupted(ring, OLD);
  check('… and the next attempt leaves that finished world alone', (await worlds()).length, 2);
  for (const id of await worlds()) if (!only.includes(id)) service.libraries.delete(id);
  const missing = await run(draft, { bytesOf: async (p) => (p.key === DROP ? null : PNG) });
  check('a picture that cannot be read: transferred without it, and named', [missing.ok, missing.missing.map((p) => `${p.tower}/${p.slide}`)], [true, ['rain/a-drop-is-born', 'river/a-drop-is-born']]);
  service.libraries.delete(missing.layer.library);
  check('a draft with errors is not saved', await run(whole).then((r) => [r.ok, r.untouched, r.errors.length > 0, service.libraries.size]), [false, true, true, 2]);

  /* == 5. Again ============================================================================================================================ */
  const found = await M.transfersOf(ring, OLD);
  check('a second visit finds the transfer', found.map((x) => x.library), only);
  check('nothing changed since', M.compare(origin.prints, M.draft((await open()).world, { onlyComplete: true }).prints), []);
  const idOf = (ref) => made.lib.store.all().find((e) => `@${e.data._ref}` === ref).id;
  const to = M.movedTo(origin, '@vw/q/river-date');
  check('old tower and question lead to the new place', [M.movedTo(origin, idOf('@vw/t/rain')).tower === origin.towers[idOf('@vw/t/rain')], to.question === origin.questions[idOf('@vw/q/river-date')], to.address.includes(first.layer.library), M.movedTo(origin, '@vw/t/harbour'), M.movedTo(origin, 'nothing')], [true, true, true, null, null]);

  const changed = clone(world);
  changed.questions.find((q) => q.id === idOf('@vw/q/rain-true')).data.prompt = 'Rain water is salt water?';
  changed.towers.find((x) => x.id === idOf('@vw/t/soil')).title = 'The soil';
  changed.questions = changed.questions.filter((q) => q.id !== idOf('@vw/q/river-place'));
  const extra = { ...clone(changed.questions[0]), id: 'new-one', ref: 'vw/q/new-one', label: 'A new one' };
  changed.questions.push(extra);
  const differs = M.compare(origin.prints, M.draft(changed, { onlyComplete: true }).prints);
  check('compared later: added, changed and gone, by name', [differs.filter((d) => d.what === 'added').map((d) => d.name), differs.filter((d) => d.what === 'changed' && d.kind === 'question').map((d) => d.id === idOf('@vw/q/rain-true')), differs.some((d) => d.what === 'changed' && d.name === 'The soil'), differs.filter((d) => d.what === 'gone').map((d) => d.id === idOf('@vw/q/river-place'))], [['A new one'], [true], true, [true]]);

  /* A corrected draft, imported by hand. */
  const hand = await M.createLayer(ring, AREA, { handle: draft.handle, title: draft.title, language: 'en', audience: '', viewpoint: '' });
  const stack = (await M.openStack(ring, hand)).stack;
  const planned = await M.plan(draft.documents, await M.planState(stack, new M.Contents(stack), async () => []));
  const imported = await M.commit(stack.top, planned.change);
  check('the draft goes through the common import as well', [planned.errors, imported.ok], [[], true]);
  /* Another world by hand with the same handle, that shares one tower name with the draft. */
  const alike = await M.createLayer(ring, AREA, { handle: draft.handle, title: 'My own valley', language: 'en', audience: '', viewpoint: '' });
  const alikeStack = (await M.openStack(ring, alike)).stack;
  const [worldDoc, regionDoc] = clone(draft.documents);
  const few = await M.plan([{ ...worldDoc, regions: worldDoc.regions.filter((r) => r.name === regionDoc.region.name || r.name === worldDoc.regions.find((x) => x.name === regionDoc.region.name).in) },
    { ...regionDoc, towers: [regionDoc.towers.find((x) => x.name === 'rain')].map((x) => ({ ...x, entrances: x.entrances.map((e) => ({ ...e, needs: [] })), bridges: undefined, questions: x.questions.map((q) => ({ ...q, covers: undefined })) })) }], await M.planState(alikeStack, new M.Contents(alikeStack), async () => []));
  check('(a small world by hand is there)', [few.errors.map((e) => `${e.code} ${e.path}`), (await M.commit(alikeStack.top, few.change)).ok], [[], true]);
  const offered = await M.candidatesFor(ring, draft);
  check('it is offered for connecting; the transferred one is not, nor one that only shares a tower name', offered.map((x) => [x.layer?.library, x.same, x.of]), [[hand, 6, 6]]);
  check('… nor can such a one be connected by its id', await M.connect(ring, alike, draft).then((r) => [r.ok, r.message !== '']), [false, true]);
  service.libraries.delete(alike);
  const joined = await M.connect(ring, hand, draft);
  const byHand = joined.ok ? await M.originOf(joined.layer) : null;
  check('connected by its names: the mapping is whole', [joined.ok, Object.keys(byHand?.questions ?? {}).length, (await M.transfersOf(ring, OLD)).length], [true, 15, 2]);
  check('… and it says that it was only connected', [M.originEntryOf(joined.layer).data.connected, M.originEntryOf(found[0]).data.connected], [true, undefined]);

  /* == 6. Taken back ============================================================================================================================ */
  const layer = found[0];
  check('what would be lost: nothing was changed or answered', await M.lossesOf(ring, layer, null).then((l) => [l.changed, l.above, l.unseen]), [false, [], 0]);
  const upper = await M.createLayer(ring, OTHER, { handle: 'above', title: 'On top', language: 'en', audience: '', viewpoint: '', base: { library: layer.library, areaId: AREA, handle: draft.handle } });
  const kept = await M.undo(ring, layer);
  check('another world lies on it: it stays, and the name is said', [kept.ok, kept.message.includes('On top'), service.libraries.has(layer.library)], [false, true, true]);
  service.libraries.delete(upper);
  check('taken back: gone with everything in it', [await M.undo(ring, layer), service.libraries.has(layer.library), (await M.transfersOf(ring, OLD)).map((x) => x.library)], [{ ok: true }, false, [hand]]);
  const once = await run();
  check('and made once more', [once.ok, once.ok && once.layer.library !== first.layer.library], [true, true]);

  /* == 7. The earlier world ====================================================================================================================== */
  check('the earlier world is the same, byte for byte, and no change was ever asked of it', [stateOf(service.libraries.get(OLD)) === oldBytes, asked.filter((x) => x.includes(OLD)).length], [true, 1]);

  /* == 8. The quiet line, and what it costs ======================================================================================================= */
  for (const id of [...service.libraries.keys()]) if (id !== OLD) service.libraries.delete(id);
  const moved = await run();
  for (let i = 0; i < 29; i += 1) await M.createLayer(ring, i % 2 === 0 ? AREA : OTHER, { handle: `other-${i}`, title: `Other ${i}`, language: 'en', audience: '', viewpoint: '' });
  const accountId = '00000001-0000-4000-8000-000000000001', key = new Uint8Array(32).fill(11);
  service.account = { accountId, loginId: 'anna', keyKeeping: 'kept', masterKeySealed: M.toBase64Url(await M.seal(key, M.aad('kernel', 'account', accountId, M.Field.AccountMasterKey, 1), new Uint8Array(32).fill(101))) };
  let tabs = 0;
  /** A new tab of the same device: its memory is empty, the device's is not. The app has just listed the collections, as when a base is opened. */
  const newTab = async () => {
    const T = await import(`${pathToFileURL(join(workspace, 'entry.mjs')).href}?tab=${tabs += 1}`);
    await T.signInWithKey('anna', key);
    await T.openCopies(service.account);
    await T.loadLibraries();
    return { T, ring: T.Ring.ofRoles([{ role: { id: 'role-anna' }, key: roleKey }]) };
  };
  const line30 = async ({ T, ring: r }, from = OLD) => {
    gets.length = 0;
    const at = performance.now();
    const found = await T.descendantsOf(r, T.orbisRows(), from);
    const ms = Math.round(performance.now() - at);
    await new Promise((done) => { setTimeout(done, 30); });
    const index = gets.filter((g) => /entries$/.test(g)).length;
    return { found, ms, index, listed: gets.filter((g) => g === '/workspace/libraries').length, files: gets.filter((g) => /\/file/.test(g)).length };
  };
  const cost = (x) => [x.found.map((d) => d.library), x.index, x.listed, x.files];
  const tabOne = await newTab();
  const cold = await line30(tabOne), warm = await line30(tabOne), none = await line30(tabOne, OTHER);
  check('30 layers, the first time: each index once, no list, no file', cost(cold), [[moved.layer.library], 30, 0, 0]);
  check('… after that nothing is asked, whichever world is opened', [cost(warm), cost(none)], [[[moved.layer.library], 0, 0, 0], [[], 0, 0, 0]]);
  const tabTwo = await newTab();
  const later = await line30(tabTwo);
  check('… nor in a new tab: the device remembers', cost(later), [[moved.layer.library], 0, 0, 0]);
  console.log(`     30 layers: first time ${cold.ms} ms and ${cold.index} questions; same tab ${warm.ms} ms; new tab ${later.ms} ms; no question`);
  const places = async ({ T, ring: r }, ...parts) => (await T.newPlacesOf(r, await T.descendantsOf(r, T.orbisRows(), OLD), parts)).map((p) => [p.kind, p.tower, p.address]);
  const way = await M.originOf(moved.layer);
  const [rain, asks, slide] = ['@vw/t/rain', '@vw/q/river-date', '@vw/s/river'].map(idOf);
  gets.length = 0;
  const here = (tower) => `#/workspace/cogita/orbis/${moved.layer.library}/tower/${encodeURIComponent(tower)}`;
  const river = way.questions[asks].split('?')[0];
  check('an old address leads to the new tower: of a tower, a question, a slide', [await places(tabTwo, 'wieza', rain), await places(tabTwo, asks), await places(tabTwo, slide)],
    [[['tower', way.towers[rain], here(way.towers[rain])]], [['question', river, here(river)]], [['slide', river, here(river)]]]);
  check('… and what did not come along leads nowhere', [await places(tabTwo, 'wieza', idOf('@vw/t/harbour')), await places(tabTwo, 'nauka')], [[], []]);
  check('… with the way read once', gets.filter((g) => /\/file/.test(g)).length <= 1);
  /* One layer changes, one is new, one goes. */
  const [, second] = [...service.libraries.keys()].filter((id) => id !== OLD && id !== moved.layer.library);
  service.libraries.get(second).entries.values().next().value.at = service.now();
  const again = await M.transfer(ring, { draft, areaId: AREA, name: 'Once more', bytesOf });
  const tabThree = await newTab();
  /* A layer with a copy here is asked twice: what changed, and two entries by name (`store/older.ts`, a restored backup). */
  check('later: only the changed layer and the new one are asked', cost(await line30(tabThree)), [[again.layer.library, moved.layer.library], 3, 0, 0]);
  service.libraries.delete(moved.layer.library);
  check('a layer that is gone is not named any more', cost(await line30(await newTab())), [[again.layer.library], 0, 0, 0]);
  service.libraries.get(again.layer.library).entries.values().next().value.at = service.now();
  const tabFour = await newTab();
  const fetched = globalThis.fetch;
  globalThis.fetch = async () => { throw new TypeError('no network'); };
  check('without a network it says what it knew', (await tabFour.T.descendantsOf(tabFour.ring, tabFour.T.orbisRows(), OLD)).map((d) => d.library), [again.layer.library]);
  globalThis.fetch = fetched;
  check('… and asks again when there is one', cost(await line30(tabFour)), [[again.layer.library], 2, 0, 0]);

  /* == 9. No answer changes ========================================================================================================================== */
  /** An answer in words, whatever the order on the card; and back onto another card (`null`: its words are not there). */
  const inWords = (card, given) => {
    const a = card.answer;
    if (a.form === 'one') return a.options[given];
    if (a.form === 'many') return given.map((i) => a.options[i]);
    if (a.form === 'match') return given.map(([l, r]) => [a.left[l], a.right[r]]);
    return given;
  };
  const onCard = (card, words) => {
    const a = card.answer, at = (list, w) => { const i = list.indexOf(w); if (i < 0) throw new Error(`"${w}" is not on the new card`); return i; };
    if (a.form === 'one') return at(a.options, words);
    if (a.form === 'many') return words.map((w) => at(a.options, w)).sort((x, y) => x - y);
    if (a.form === 'match') return words.map(([l, r]) => [at(a.left, l), at(a.right, r)]);
    if (a.form === 'order' || a.form === 'build') { const tiles = [...a.items, ...a.extra ?? []]; words.forEach((w) => at(tiles, w)); }
    return words;
  };
  const others = (card, r) => {
    const a = card.answer;
    const typed = (w) => [w.toUpperCase(), w.toLowerCase(), `${w}x`, w.slice(1), `x${w}`, w.replace(/[^\p{L}\d ]/gu, ''), `^${w}`];
    switch (a.form) {
      case 'one': return a.options.map((_o, i) => i).filter((i) => i !== r);
      case 'many': return [...a.options.map((_o, i) => (r.includes(i) ? r.filter((x) => x !== i) : [...r, i].sort((x, y) => x - y))), a.options.map((_o, i) => i)].filter((x) => x.length > 0);
      case 'text': return [...a.accepted, ...a.accepted.flatMap(typed)];
      case 'gap': return a.gaps === undefined ? [...a.accepted, ...a.accepted.flatMap(typed)] : r.flatMap((w, i) => typed(w).map((x) => r.map((y, j) => (j === i ? x : y))));
      case 'number': return [0.5, 1, 1.01, 1.05, 2].flatMap((k) => [String(a.values[0] * k), String(a.values[0] + k)]);
      case 'truefalse': return [!r];
      case 'order': case 'build': return [[...r].reverse(), r.slice(1), ...(a.alternatives ?? []), ...(a.extra?.length ? [[...r, a.extra[0]]] : [])];
      case 'match': return [r.map(([l], i) => [l, r[(i + 1) % r.length][1]])];
      case 'point': return [{ lat: r.lat + 5, lon: r.lon }];
      case 'date': return ['1', '3000-01-01'];
      default: return [];
    }
  };
  /** Every question that Orbis can ask, as drafted, against the card of today. */
  const compared = async (name, doc, prepare = () => undefined) => {
    const base = await M.memoryBase(doc, { libraryId: randomUUID(), areaId: AREA });
    if (base.error !== undefined) return { name, asked: 0, answers: 0, bad: [`${name}: ${base.error}`] };
    prepare(base.lib.store.all());
    const earlier = await M.readEarlier(base.lib, name);
    const bad = [];
    let asked = 0, answers = 0;
    for (const q of earlier.questions) {
      const { ask, shown } = M.askOf(q);
      if (M.faultsOf(ask).length > 0) continue;
      const entity = base.lib.entity(q.id);
      let counted = false;
      for (const seed of ['a', 'b', 'c']) {
        const was = M.questionCard(entity, seed), is = M.cardOf({ ask, name: q.id, n: 1 }, seed, earlier.language);
        const place = `${name}, ${entity.data._ref ?? q.id}`;
        if (was === null) continue;
        if (is === null) { bad.push(`${place}: no card`); break; }
        const r = right(was, entity.data);
        try {
          if (!M.checkCard(was, r).correct) { bad.push(`${place}: the check does not know the right answer`); break; }
          for (const one of [r, ...others(was, r)]) {
            const words = inWords(was, one);
            /* A long list of pairs is asked whole now: what the old card did not show is answered rightly. */
            if (shown !== null && was.answer.form === 'match') { const all = is.answer, there = new Set(words.map(([l]) => l)); words.push(...all.pairs.filter(([l]) => !there.has(all.left[l])).map(([l, r]) => [all.left[l], all.right[r]])); }
            answers += 1;
            if (M.checkCard(was, one).correct !== M.checkCard(is, onCard(is, words)).correct) bad.push(`${place}: ${JSON.stringify(words)}`);
          }
        } catch (e) { bad.push(`${place}: ${e.message}`); }
        if (!counted) { asked += 1; counted = true; }
      }
    }
    return { name, asked, answers, bad, earlier };
  };
  const folder = new URL('../../templates/cogita/', import.meta.url);
  let examples = 0, allAsked = 0, allAnswers = 0;
  const changedAnswers = [];
  for (const file of (await readdir(folder)).filter((x) => x.endsWith('.json')).sort()) {
    const doc = JSON.parse(await readFile(new URL(file, folder), 'utf8'));
    if (!(doc.entities ?? []).some((e) => [e.kind, ...(e.kinds ?? [])].includes('question'))) continue;
    const got = await compared(file, doc);
    examples += 1; allAsked += got.asked; allAnswers += got.answers; changedAnswers.push(...got.bad);
  }
  const own = await compared('the invented world', fixture);
  check('every example with questions: what was right is right, what was wrong is wrong', [examples > 6, allAsked > 25, changedAnswers, own.bad], [true, true, [], []]);
  const q = (ref, data) => ({ ref: `@sg/q/${ref}`, kind: 'question', data: { about: ['@sg/t/angular'], group: 'sg/signs', ...data } });
  const signs = {
    format: fixture.format, version: fixture.version, name: 'Signs', kinds: fixture.kinds, entities: [
      { ref: '@sg/a/web', kind: '@vw/k/area', data: { name: 'Web' } },
      { ref: '@sg/t/angular', kind: '@vw/k/topic', data: { name: 'Angular', area: '@sg/a/web' } },
      { ref: '@sg/u/angular', kind: '@vw/k/unit', data: { name: 'Signs of a component', leads: '@sg/t/angular' } },
      { ref: '@sg/s/one', kind: '@vw/k/slide', data: { title: 'Signs', text: 'A class carries [@Component] or [@Input, once]. In a path, a[@id] asks for a sign, and `b[@sg/t/angular]` is code. It is told in [@sg/t/angular, p. 3], and in [@sg/t/angular][@Nobody].', about: ['@sg/t/angular'] } },
      q('xpath', { form: 'text', prompt: 'Which path finds every a with an id?', answers: ['a[@id]', '//a[@id]'], explanation: 'So a[@id] it is.' }),
      q('one', { form: 'one', prompt: 'What makes a class a component?', options: ['[@Component]', '[@Input]', '![@Output]', '[[Angular|@sg/t/angular]]', '[@sg/t/angular]'], correct: [0], feedback: ['', 'See [@Nowhere].', '', '', ''] }),
      q('many', { form: 'many', prompt: 'Which are signs?', options: ['a[@id]', '[@Component]', '[@Input]', 'none'], correct: [0, 1] }),
      q('order', { form: 'order', prompt: 'From the outside in.', items: ['[@Component]', 'x [@Input] y', '[@Output]'] }),
      q('build', { form: 'build', prompt: 'Build it.', items: ['a', '[@id]'], extra: ['[@name]'], alternatives: [['a', '[@name]']], preview: 'text' }),
      q('match', { form: 'match', prompt: 'Pair them.', left: ['[@Component]', '[@Input]'], right: ['a[@class]', 'a[@value]'] }),
      q('gap', { form: 'gap', prompt: 'Above a class stands [[@Component]], above a field [[@Input]].' }),
      q('choice', { form: 'gap', prompt: 'It is [[[@id]]] here and [[b]] there.', choices: [['[@id]', '[@name]'], ['b', '[@b]']] }),
      q('true', { form: 'truefalse', prompt: 'a[@id] is a path.', value: true })
    ],
    flows: [{ ...clone(fixture.flows[0]), ref: '@sg/f/one', name: 'Signs', unit: '@sg/u/angular', start: 's1', graph: { nodes: [{ id: 's1', type: 'show', config: { of: '@sg/s/one' } }, { id: 'q1', type: 'question', config: { of: '@sg/q/xpath' } }, { id: 'end', type: 'end', config: {} }], edges: [{ id: 'e1', from: 's1', out: 'next', to: 'q1', in: 'in' }, { id: 'e2', from: 'q1', out: 'right', to: 'end', in: 'in' }] } }]
  };
  /* In a text an entry is named by its id. */
  const signed = await compared('signs', signs, (entries) => {
    const id = entries.find((e) => e.data._ref === 'sg/t/angular').id;
    for (const e of entries) for (const [k, v] of Object.entries(e.data)) if (!k.startsWith('_') && k !== 'about') e.data[k] = JSON.parse(JSON.stringify(v).replaceAll('[@sg/t/angular', `[@${id}`).replaceAll('|@sg/t/angular', `|@${id}`));
  });
  check('signs that look like references are answers here, in every form', [signed.asked, signed.bad], [9, []]);
  console.log(`     ${allAsked} questions of ${examples} examples and ${own.asked + signed.asked} invented ones, ${allAnswers + own.answers + signed.answers} answers given to the old and the new card`);
  const signDraft = M.draft(signed.earlier), told = signDraft.documents.flatMap((d) => d.towers ?? [])[0]?.slides.map((x) => x.text).join() ?? '';
  check('on a slide only a reference that leads to an entry becomes words', ['[@Component]', '[@Input, once]', 'a[@id]', '`b[@', '^[Angular, p. 3]', '^[Angular][@Nobody]'].filter((x) => !told.includes(x)), []);
  const open9 = line(signDraft.report, 'decide', 'unresolved');
  check('… and what stayed is named with its signs', [open9?.details.some((d) => d.what === 'Signs' && d.why.includes('[@Component]') && d.why.includes('[@Nobody]')), open9?.details.some((d) => /\[@[0-9a-f-]{36}\]/.test(d.why) && d.why.includes('[[Angular|'))], [true, true]);

  /* == 10. Named, not dropped ========================================================================================================================= */
  const marked = clone(world);
  const give = (ref, data) => { const one = marked.questions.find((x) => x.id === idOf(ref)); Object.assign(one.data, data); return one; };
  give('@vw/q/cloud-many', { evidence: false, core: true, alwaysAsk: true, share: 'clouds' });
  const markedDraft = M.draft(marked, { onlyComplete: true });
  const markedQuestion = (name) => markedDraft.documents.flatMap((d) => d.towers ?? []).flatMap((x) => x.questions).find((x) => x.name === name);
  const lost10 = line(markedDraft.report, 'stays', 'questionFields')?.details ?? [];
  const whyOf = (ref) => lost10.find((d) => d.id === idOf(ref))?.why ?? '';
  check('no proof is proposed where the author said that it is none', [markedQuestion('cloud-many').covers, question('cloud-many').covers !== undefined], [undefined, true]);
  check('… nor for a question of the same group', markedQuestion('cloud-gap').covers === undefined);
  check('key question, asked always, shared parts, no proof, names of mistakes: named', [['no proof', 'key question', 'always asked', 'shares', 'clouds'].filter((w) => !whyOf('@vw/q/cloud-many').includes(w)), whyOf('@vw/q/rain-one').includes('salt')], [[], true]);
  give('@vw/q/cloud-match', { show: 2 });
  give('@vw/q/cloud-many', { show: 2 });
  const long = M.draft(marked, { onlyComplete: true });
  const longQuestion = (name) => long.documents.flatMap((d) => d.towers ?? []).flatMap((x) => x.questions).find((x) => x.name === name);
  check('a long list comes along whole, and is to be looked at', [longQuestion('cloud-match')?.ask.show, longQuestion('cloud-match')?.ask.left.length, longQuestion('cloud-many')?.ask.show, line(long.report, 'decide', 'shownAll')?.details.map((d) => d.id).sort()], [undefined, 3, undefined, [idOf('@vw/q/cloud-many'), idOf('@vw/q/cloud-match')].sort()]);
  give('@vw/q/cloud-match', { show: 12 });
  give('@vw/q/cloud-many', { show: undefined });
  const same10 = M.draft(marked, { onlyComplete: true });
  check('… but not where nothing changes', [line(same10.report, 'decide', 'shownAll'), same10.documents.flatMap((d) => d.towers ?? []).flatMap((x) => x.questions).find((x) => x.name === 'cloud-match')?.ask.show], [undefined, undefined]);
  const behind = line(draft.report, 'stays', 'towerQuestions');
  check('questions of a tower that stays behind are counted and named with it', [behind?.count, behind?.details.map((d) => [d.what, d.why.includes('Harbours')])], [1, [['Where does a harbour lie well?', true]]]);

  /* == 11. Two tabs ==================================================================================================================================== */
  const clear = () => { for (const id of [...service.libraries.keys()]) if (id !== OLD) service.libraries.delete(id); for (const k of [...local.keys()]) if (k.startsWith(LOCK)) local.delete(k); tabClosed(); };
  /** Tab one stands still before the request that saves everything; `other` happens meanwhile. */
  const during = async (other) => {
    let go;
    const still = new Promise((r) => { go = r; });
    let reached;
    const there = new Promise((r) => { reached = r; });
    let once = true;
    service.hook = async (_m, url, when) => { if (once && when === 'before' && url.pathname.endsWith('/save')) { once = false; reached(); await still; } return undefined; };
    const one = run();
    await there;
    const said = await other();
    go();
    const got = await one;
    service.hook = null;
    return { got, said };
  };
  const two = await import(`${pathToFileURL(join(workspace, 'entry.mjs')).href}?second`);
  const second2 = () => two.transfer(ring, { draft, areaId: AREA, name: draft.title, bytesOf });
  for (const there of [true, false]) {
    const how = there ? 'with locks' : 'without locks';
    locksThere = there;
    clear();
    const { got, said } = await during(second2);
    check(`two tabs, ${how}: the first finishes its world, the second is refused and touches nothing`, [got.ok, got.ok && service.libraries.has(got.layer.library), said.ok, said.untouched, /another tab/.test(said.message), service.libraries.size], [true, true, false, true, true, 2]);
    clear();
    const other = await during(async () => { await two.clearInterrupted(ring, OLD).catch(() => undefined); return two.attemptOf(OLD); });
    check(`… and clearing up beside it takes nothing away, ${how}`, [other.got.ok, service.libraries.size, other.said], [true, 2, 'running']);
  }
  /* A tab that died without locks: after ten minutes it counts as gone, not before. */
  clear();
  service.hook = (_m, url, when) => (when === 'before' && url.pathname.endsWith('/save') ? NEVER : undefined);
  void run();
  await new Promise((r) => { setTimeout(r, 300); });
  service.hook = null;
  const noteKey = () => [...local.keys()].find((k) => k.startsWith(LOCK));
  const age = (minutes) => { const all = JSON.parse(local.get(noteKey())); for (const one of Object.values(all)) one.at -= minutes * 60000; local.set(noteKey(), JSON.stringify(all)); };
  await two.clearInterrupted(ring, OLD).catch(() => undefined);
  const young = [service.libraries.size, await two.attemptOf(OLD)];
  if (noteKey() !== undefined && typeof Object.values(JSON.parse(local.get(noteKey())))[0] === 'object') age(11);
  const old11 = await two.attemptOf(OLD);
  const leftover = [...service.libraries.values()].find((l) => l.id !== OLD);
  /* Something stands in it, even if nobody can read it: then it is no leftover. */
  leftover?.entries.set('x', { entryId: 'x', kind: 'orbis-region', epoch: 1, sealed: 'AAAA', version: 1, createdAt: iso(1), at: service.now(), deletedAt: null, publishedAt: null, publishedAs: null });
  const kept11 = JSON.stringify([...local]);
  await two.clearInterrupted(ring, OLD).catch(() => undefined);
  const holds = service.libraries.size;
  leftover?.entries.clear();
  local.clear(); for (const [k, v] of JSON.parse(kept11)) local.set(k, v);
  await two.clearInterrupted(ring, OLD);
  check('without locks: a young note is left alone, an old one is a leftover, and only an empty collection goes', [young, old11, holds, service.libraries.size, await two.attemptOf(OLD)], [[2, 'running'], 'left', 2, 1, 'none']);
  locksThere = true;
  /* A note belongs to the account that made it. */
  clear();
  M.knowWho({ accountId: 'anna' });
  const reached11 = new Promise((r) => { service.hook = (_m, url, when) => { if (when !== 'before' || !url.pathname.endsWith('/save')) return undefined; r(); return NEVER; }; });
  void run();
  await reached11;
  service.hook = null;
  tabClosed();
  const mine11 = await M.attemptOf(OLD);
  M.knowWho({ accountId: 'ben' });
  const his = await M.attemptOf(OLD);
  await M.clearInterrupted(ring, OLD);
  const untouched11 = service.libraries.size;
  M.knowWho({ accountId: 'anna' });
  await M.clearInterrupted(ring, OLD);
  M.knowWho(null);
  check('a note belongs to one account', [mine11, his, untouched11, service.libraries.size], ['left', 'none', 2, 1]);
  /* The answer to the last request is lost AND a look says nothing: the world that was saved is never deleted. */
  clear();

  /* == 12. Only connected =============================================================================================================================== */
  const made12 = await M.createLayer(ring, AREA, { handle: draft.handle, title: draft.title, language: 'en', audience: '', viewpoint: '' });
  const stack12 = (await M.openStack(ring, made12)).stack;
  const plan12 = await M.plan(draft.documents, await M.planState(stack12, new M.Contents(stack12), async () => []));
  await M.commit(stack12.top, plan12.change);
  const join12 = await M.connect(ring, made12, draft);
  const before12 = await seen(made12);
  const [listed12] = await M.transfersOf(ring, OLD);
  check('(connected and found)', [join12.ok, listed12?.library], [true, made12]);
  check('taking the connection away leaves the world made by hand', [(await M.undo(ring, listed12)).ok, service.libraries.has(made12)], [true, true]);
  const after12 = service.libraries.has(made12) ? await seen(made12) : { towers: [] };
  check('… whole, only no longer connected, and it can be connected again', [JSON.stringify(after12.towers) === JSON.stringify(before12.towers), (await M.transfersOf(ring, OLD)).length, (await M.candidatesFor(ring, draft)).map((x) => x.layer?.library)], [true, 0, [made12]]);
  check('the earlier world is the same, byte for byte, at the very end', stateOf(service.libraries.get(OLD)) === oldBytes);
} catch (e) { failed += 1; console.error('FAIL the check stopped:', e); }

await rm(workspace, { recursive: true, force: true });
console.log(failed === 0 ? `\norbis-transfer: ${passed} ok` : `\norbis-transfer: ${failed} failed, ${passed} ok`);
process.exit(failed === 0 ? 0 : 1);
