/**
 * 2026-12-29 — THE REVIEW LOG AND ORBIS FOR ASSISTANTS, the browser's half (documentation/orbis/REVIEW-LOG.md); the service's half is
 * `backend/Api.Tests/ReviewChecks.cs`. The real code against a service in the memory (harness/reviewMemory.mjs):
 *   - labels, slots, a sealed record: the same bytes as in the service (fixtures/review-vectors.json, read by both);
 *   - the keys: the first one stays, one per epoch, R0 goes on, none is made by who cannot know R0;
 *   - what "changed" means, also when only a Lexicon entry changed that a tower builds on;
 *   - a changed Lexicon entry reaches the assistant by the way it really goes: written, quiet, the marks asked, the part built and sent anew;
 *   - somebody left: nothing goes under the old key of a link, a leader's browser makes a new one by itself, the secret stays;
 *   - the snapshot of a layer of Orbis: exports as they are, only changed pieces sent again, the review part only with the right;
 *   - the page on a phone (390 and 320 px) in three languages, in a headless browser.
 *
 *   node scripts/app-review-check.mjs [folder for pictures]      --write: makes the fixture anew
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';
import { reviewAnswer, reviewStubs } from './harness/reviewMemory.mjs';

const APP = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
const FIXTURE = fileURLToPath(new URL('fixtures/review-vectors.json', import.meta.url));
const args = process.argv.slice(2);
const write = args.includes('--write');
const shots = args.find((a) => !a.startsWith('--'));
const out = mkdtempSync(join(tmpdir(), 'app-review-'));
const written = {};
for (const [name, text] of Object.entries(reviewStubs)) { written[name] = join(out, `${name.replace('/', '-')}.js`); writeFileSync(written[name], text); }

let failed = 0, passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; }
  failed += 1;
  console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 1200)}\n  want ${JSON.stringify(want)?.slice(0, 1200)}`);
};

/* -- 1. In node --------------------------------------------------------------------------------------------------------- */

const seedFile = join(out, 'seed.ts').replace(/\\/g, '/');
writeFileSync(seedFile, `// @ts-nocheck
import { planInto, openWorld, saveChange } from '${APP}importPage/orbisFlow';
import { createLayer } from '${APP}orbis/store/layer';
import { NO_LIBRARY } from '${APP}orbis/content/content';
import { exampleWorld, exampleRegion, exampleTower } from '${APP}orbis/import/example';
export async function seed(lexicon) {
  const examples = [exampleWorld(), exampleRegion(), exampleTower()].map((d) => JSON.stringify(d).replaceAll(NO_LIBRARY, lexicon));
  const id = await createLayer({}, 'area', { handle: 'motion', title: 'Motion', language: 'en', audience: '', viewpoint: '' });
  await importInto(id, examples);
  return id;
}
export async function importInto(id, docs) {
  const reopen = async () => { const got = await openWorld({}, id); return 'fault' in got ? null : got.stack; };
  const make = (stack) => planInto(docs, stack, async () => []);
  const stack = await reopen();
  const plan = await make(stack);
  if (plan.change === null) throw new Error('no change: ' + JSON.stringify(plan.errors).slice(0, 600));
  const saved = await saveChange(stack, plan.change, { reopen, plan: make });
  if (saved.kind !== 'saved') throw new Error('not saved: ' + saved.kind);
}
`);
const entry = join(out, 'node.ts');
writeFileSync(entry, [
  `export * from '${seedFile}';`,
  ...['review/reviewRecord', 'review/reviewKeys', 'review/reviewState', 'review/reviewPart', 'review/targets', 'review/openLog', 'aiAccess/orbisSnapshot', 'aiAccess/aiAccess', 'aiAccess/AlsoReadsWorld'].map((f) => `export * from '${APP}${f}';`),
  `export { aadText, open, seal, fromBase64Url, toBase64Url } from '${APP}core/crypto';`,
  `export { exportRegion, exportTower, exportWorld } from '${APP}orbis/import/export';`,
  `export { planState } from '${APP}orbis/store/planState';`,
  `export { Contents, openStack } from '${APP}orbis/store/openStack';`
].join('\n'));
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(out, 'node.mjs'), jsx: 'automatic', logLevel: 'error',
  loader: { '.css': 'empty', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' }, nodePaths: [fileURLToPath(new URL('../node_modules', import.meta.url))],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: 'http://review.test' }) }, plugins: [{ name: 'memory', setup: reviewAnswer(written, APP) }]
});
const warn = console.warn;
console.warn = () => undefined;
globalThis.BroadcastChannel = undefined;
const realFetch = globalThis.fetch;
globalThis.fetch = async () => { throw new Error('nothing real is asked'); };
globalThis.__mem = { libs: new Map(), files: new Map(), down: false };
const M = await import(pathToFileURL(join(out, 'node.mjs')).href);
const mem = globalThis.__mem;
const b64 = (bytes) => M.toBase64Url(bytes);

if (write) {
  const library = '0193f0aa-1111-7222-8333-444455556666', note = '0193f0aa-aaaa-7bbb-8ccc-ddddeeeeffff';
  const key = crypto.getRandomValues(new Uint8Array(32)), slotKey = crypto.getRandomValues(new Uint8Array(32));
  const text = 'Zażółć gęślą jaźń – „so“ 🙂';
  const target = `${library}:17`;
  const slots = {};
  for (const id of [target, library, 'ąę']) slots[id] = await M.slotOf(slotKey, id);
  const record = { v: 1, kind: 'check', targets: [target], names: ['inertia'], result: 'changes', text, by: { name: 'Ala' }, state: 12, prints: { [target]: '0011223344556677', [note]: '8899aabbccddeeff' } };
  writeFileSync(FIXTURE, `${JSON.stringify({
    says: 'Made by scripts/app-review-check.mjs --write. Read there and by backend/Api.Tests/ReviewChecks.cs. The keys are only for this file.',
    library, note, key: b64(key), slotKey: b64(slotKey), keyAad: M.aadText(M.keyAad(library, 3)), noteAad: M.aadText(M.noteAad(library, note)), partAad: M.aadText(M.partAad(library)),
    slots, text, sealedNote: b64(await M.sealRecord(key, library, note, record))
  }, null, 2)}\n`);
}
const f = JSON.parse(readFileSync(FIXTURE, 'utf8'));
check('labels as in the service', [M.aadText(M.keyAad(f.library, 3)), M.aadText(M.noteAad(f.library, f.note)), M.aadText(M.partAad(f.library))], [f.keyAad, f.noteAad, f.partAad]);
check('slots as in the service', await Promise.all(Object.keys(f.slots).map((id) => M.slotOf(M.fromBase64Url(f.slotKey), id))), Object.values(f.slots));
const opened = await M.openRecord(M.fromBase64Url(f.key), f.library, f.note, M.fromBase64Url(f.sealedNote));
check('a sealed record opens word for word', [opened?.text, opened?.result, Object.keys(opened?.prints ?? {}).length], [f.text, 'changes', 2]);
check('not under another id, collection or key', [
  await M.openRecord(M.fromBase64Url(f.key), f.library, f.library, M.fromBase64Url(f.sealedNote)),
  await M.openRecord(M.fromBase64Url(f.key), f.note, f.note, M.fromBase64Url(f.sealedNote)),
  await M.openRecord(M.fromBase64Url(f.slotKey), f.library, f.note, M.fromBase64Url(f.sealedNote))
], [null, null, null]);
check('what is no record is none', [
  M.readRecord(null), M.readRecord({ v: 2, kind: 'check' }), M.readRecord({ v: 1, kind: 'order' }), M.readRecord({ v: 1, kind: 'message', text: 5, targets: 'x' })
], [null, null, null, { v: 1, kind: 'message', by: {} }]);

/* What changed. */
const nowOf = (id) => ({ a: '5', b: '7' })[id];
const then = { t: '1', a: '5', b: '6' };
const T = (print, ...rests) => ({ id: 't', print, rests });
check('changed: nothing, itself, only what it builds on; unknown things not; without a fingerprint always', [
  M.changedSince(T('1', 'a'), then, nowOf), M.changedSince(T('2', 'a'), then, nowOf), M.changedSince(T('1', 'a', 'b'), then, nowOf), M.changedSince(T('1', 'z'), then, nowOf), M.changedSince(T('1'), undefined, nowOf)
], [[], ['t'], ['b'], [], ['t']]);
check('a fingerprint does not depend on the order of keys, but on that of a list',
  [await M.printOf({ b: [1, { d: 2, c: undefined }], a: 'x' }) === await M.printOf({ a: 'x', b: [1, { d: 2 }] }), await M.printOf({ a: [1, 2] }) === await M.printOf({ a: [2, 1] })], [true, false]);

/* The keys. */
const lib0 = 'aaaaaaaa-0000-4000-8000-000000000001';
const page = () => M.loadReview(lib0);
await page();
const s = mem.review;
const areas = globalThis.__areaKeys;
const [k1, k2] = await Promise.all([page(), page()]).then(([a, b]) => Promise.all([M.reviewKeys({}, 'area', lib0, a), M.reviewKeys({}, 'area', lib0, b)]));
check('keys: two browsers that begin at once end with the same key', [b64(k1.now) === b64(k2.now), b64(k1.slotKey) === b64(k1.now), s.keys.get(lib0).size], [true, true, 1]);
check('keys: what is stored does not hold R', JSON.stringify([...s.keys.get(lib0)]).includes(b64(k1.now)), false);
s.epoch = 2;
areas.set(2, new Uint8Array(32).fill(2));
const k3 = await M.reviewKeys({}, 'area', lib0, await page());
check('keys: a new epoch has a key of its own, the slots stay', [b64(k3.now) !== b64(k1.now), b64(k3.slotKey) === b64(k1.slotKey), k3.byEpoch.size], [true, true, 2]);
const kept = new Map(areas);
areas.clear();
areas.set(3, new Uint8Array(32).fill(3));
s.epoch = 3;
check('keys: who can open none of the rows makes none', [await M.reviewKeys({}, 'area', lib0, await page()), s.keys.get(lib0).size], [null, 2]);
areas.clear();
areas.set(1, kept.get(1));
s.epoch = 2;
const old = await M.reviewKeys({}, 'area', lib0, await page());
check('keys: who left holds only the old one and cannot write', [old.now, [...old.byEpoch.keys()]], [null, [1]]);
await M.addNote(k3, lib0, { v: 1, kind: 'message', text: 'later' });
check('keys: and cannot open what came later', (await M.openNotes(old, lib0, (await page()).notes)).closed, 1);
s.epoch = 1;

/* A key that opens for nobody: only who leads begins anew; the slots go on where an older row still opens. */
areas.clear();
areas.set(1, kept.get(1));
const lib1 = 'aaaaaaaa-0000-4000-8000-000000000009';
await M.loadReview(lib1);
s.keys.get(lib1).set(1, b64(await M.seal(new Uint8Array(32).fill(9), M.keyAad(lib1, 1), new Uint8Array(64))));
mem.libs.set(lib1, { libraryId: lib1, areaId: 'area', name: 'Lost', kind: 'knowledge', writes: true, entries: new Map() });
s.leads = false;
const asWriter = [await M.openLog({}, lib1), await M.restartKey({}, 'area', lib1)];
s.leads = true;
const asLeader = await M.openLog({}, lib1);
check('a lost key: a writer cannot begin anew, a leader is offered it', [asWriter, asLeader], [[{ why: 'locked' }, false], { why: 'locked', areaId: 'area' }]);
check('a lost key: begun anew, the log opens', [await M.restartKey({}, 'area', lib1), 'log' in await M.openLog({}, lib1)], [true, true]);
const good = s.keys.get(lib1).get(1);
check('a key that opens is never replaced', [await M.restartKey({}, 'area', lib1), s.keys.get(lib1).get(1) === good], [true, true]);
s.page = 2;
const many = await M.reviewKeys({}, 'area', lib1, await M.loadReview(lib1));
await M.changeHolds(lib1, 'take', await M.slotsOf(many, ['a', 'b', 'c', 'd', 'e']));
s.names.set('role-me', 'Ala');
await M.addNote(many, lib1, { v: 1, kind: 'message', text: 'x', by: { name: 'Somebody else' } });
const read = (await M.openLog({}, lib1)).log;
check('reservations come in pages, and all of them', [(await M.loadReview(lib1)).holds.length, read.holds.length, new Set(read.holds.map((h) => h.slot)).size], [2, 5, 5]);
check('the name of a person comes from the area, by the role the service names', read.names.get(read.notes[0].row.roleId), 'Ala');
s.page = 500;
mem.libs.delete(lib1);

/* A layer of Orbis. */
const lexicon = 'bbbbbbbb-0000-4000-8000-000000000002', entryId = 'cccccccc-0000-4000-8000-000000000003';
const term = { id: entryId, kind: 'term', data: { _ref: 'physics/inertia', title: 'Inertia' } };
mem.libs.set(lexicon, { libraryId: lexicon, areaId: 'area', name: 'Words', kind: 'knowledge', writes: true, entries: new Map(), list: [term], rev: 1 });
const world = await M.seed(lexicon);
const built = await M.openOrbis({}, world);
const stack = (await M.openStack({}, world)).stack;
const state = M.planState(stack, new M.Contents(stack));
const { doc } = built;
check('snapshot: the world is the export as it is', JSON.stringify(doc.world), JSON.stringify(M.exportWorld(state)));
const pieces = new Map(built.pieces.map((p) => [p.hash, JSON.parse(p.json)]));
let same = doc.towers.length > 0;
for (const t of doc.towers) same &&= JSON.stringify(pieces.get(t.piece).towers.find((x) => x.id === t.id).tower) === JSON.stringify((await M.exportTower(state, t.id)).tower);
check('snapshot: every tower is the export as it is, in its piece', same);
check('snapshot: every tower lies in a region the index names', doc.towers.every((t) => doc.regions.some((r) => r.name === t.region)) && doc.regions.every((r) => r.json.name === r.name));
check('snapshot: a head without a format', Object.keys(doc.head), ['version', 'part', 'collection', 'state']);
const set = await M.targetsOf({}, world, 'orbis');
const restful = set.targets.filter((t) => t.rests !== undefined);
check('targets: the world and its towers; what a tower names in the Lexicon is found by its short name',
  [set.targets.length, set.targets[0].id, restful.length > 0, restful.every((t) => t.rests[0] === entryId), Object.keys(set.others)], [doc.towers.length + 1, world, true, true, [entryId]]);
check('targets: nothing of the Lexicon but the name the tower uses and a fingerprint', [Object.keys(set.others[entryId]).sort(), set.others[entryId].name, set.others[entryId].print.length], [['name', 'print'], 'lex:inertia', 16]);

/* The log over it. */
const ids = set.targets.map((t) => t.id);
const slots = await M.slotsOf(k1, ids);
const tower = restful[0];
const prints = M.printsOf([tower], (id) => set.others[id]?.print);
const noteOf = (id, actor) => ({ row: { id, actor, roleId: null, createdAt: '' }, record: { v: 1, kind: 'check', result: 'good', targets: [tower.id], prints } });
const hold = (kind, until) => ({ slot: slots[ids.indexOf(tower.id)], state: kind, until: new Date(until).toISOString(), mine: false });
const itemOf = (theSet, notes, holds = []) => M.logOf(theSet, slots, notes, holds, 1000).byId.get(tower.id.toLowerCase());
const one = itemOf(set, [noteOf('1', 'ai')]);
check('log: a check by an assistant is not one by a person', [one.check, one.byPerson, one.byAssistant?.holds, M.groupOf(one)], ['checked', null, true, 'checked']);
term.data = { ...term.data, title: 'Inertia, said better' };
const moved = await M.targetsOf({}, world, 'orbis');
const due = itemOf(moved, [noteOf('1', 'human')]);
check('log: only the Lexicon entry changed - the tower is due again, and it says why', [moved.targets.every((t, at) => t.print === set.targets[at].print), due.check, due.changed], [true, 'changed', [entryId]]);
check('log: what ran out is free, what waits waits', [M.groupOf(itemOf(set, [], [hold('taken', 500)])), M.groupOf(itemOf(set, [], [hold('waiting', 5000)]))], ['never', 'waiting']);

/* The way to the service: only what changed is sent again, the review part only with the right. */
const made = await M.createAiAccess({}, 'area', [world], 30);
const link = s.links.get(made.id);
const list = () => M.loadAiAccess('area');
const keyOfLink = await M.accessKey({}, 'area', (await list()).accesses[0]);
const plain = async (label, sealed) => gunzipSync(await M.open(keyOfLink, label, sealed)).toString();
check('AI access: made without a failure', [made.refresh.failed, made.refresh.reason], [0, undefined]);
const snapshot = JSON.parse(await plain(M.snapshotAad(world), link.parts.get(world).sealed));
{
  /* The service shows an older state than this device (a restored backup), or cannot be reached: no copy is made for the assistants. */
  const mem = globalThis.__mem, l = mem.libs.get(world), entries = l.entries;
  const said = async () => M.openOrbis({}, world).then(() => 'made', (e) => e.message);
  mem.copies = new Map();
  const [now, first] = [await said(), [...entries].find(([, e]) => e.kind === 'orbis-world')];
  l.entries = new Map([...entries, [first[0], { ...first[1], version: first[1].version - 1 }]]);
  const older = await said();
  l.entries = entries;
  delete mem.copies;
  check('AI access: no snapshot of a state that is not decided', [now, /older state/.test(older), await said()], ['made', true, 'made']);
}
check('AI access: the snapshot of the layer', [snapshot.v, snapshot.name, snapshot.entries, snapshot.orbis.towers.length, link.parts.get(world).entries], [2, 'Motion', [], doc.towers.length, doc.towers.length]);
let whole = true;
for (const t of snapshot.orbis.towers) whole &&= JSON.parse(await plain(M.textAad(world), link.texts.get(world).get(t.piece))).towers.some((x) => x.id === t.id);
check('AI access: and its pieces, every tower in one', whole);
check('AI access: no review part without the right', [link.reviews.size, (await M.reviewJobs({}, 'area', await list())).length, s.sent.includes('PUT review')], [0, 0, false]);
check('AI access: nothing changed, nothing sent', [await M.refreshAiAccess({}, 'area'), M.partsNeedingBuild(await list(), world).length], [{ refreshed: 0, failed: 0 }, 0]);

link.review = true;
s.sent.length = 0;
const given = await M.refreshAiAccess({}, 'area');
check('review part: with the right it is brought, the snapshot stays as it is', [given, s.sent], [{ refreshed: 1, failed: 0 }, ['PUT review']]);
const part = JSON.parse(await plain(M.partAad(world), link.reviews.get(world).sealed));
const row = await M.reviewKeys({}, 'area', world, await M.loadReview(world));
check('review part: keys, slot key, targets with fingerprints', [part.keys, part.slotKey, part.targets.length, part.targets.every((t) => t.print.length === 16), part.state, part.name],
  [[{ epoch: 1, key: b64(row.now) }], b64(row.slotKey), ids.length, true, doc.state, 'Motion']);
const markOf = () => link.reviews.get(world).mark;
check('review part: its mark says state, epoch, what it rests on and shape', new RegExp(`^${(await list()).accesses[0].parts[0].mark.replace('.', '\\.')}:e1:r[0-9a-f]{16}:f1$`).test(markOf()));
check('review part: it says inside what it rests on; the service gets this only sealed', [part.rests, JSON.stringify([markOf(), link.reviews.get(world).rests]).includes(lexicon)], [{ [lexicon]: '1.1' }, false]);

/* A CHANGED LEXICON ENTRY REACHES THE ASSISTANT: nothing in the layer changed, somebody wrote in the Lexicon of another area. */
const inPart = async () => { const p = JSON.parse(await plain(M.partAad(world), link.reviews.get(world).sealed)); return [p.others[entryId].print, p.targets.find((t) => t.id === tower.id).print]; };
const wasIn = await inPart(), wasMark = markOf();
mem.libs.get(lexicon).areaId = 'words';
check('Lexicon: nothing written, nothing due', await M.refreshAiAccess({}, 'area'), { refreshed: 0, failed: 0 });
term.data = { ...term.data, title: 'Inertia, once more' };
mem.libs.get(lexicon).rev += 1;
let hidden = () => undefined;
globalThis.window = { setTimeout, clearTimeout, dispatchEvent: () => true, location: { origin: 'http://x' } };
globalThis.document = { visibilityState: 'hidden', addEventListener: (_name, f_) => { hidden = f_; } };
s.sent.length = 0;
M.libraryWritten({}, 'words', lexicon);
check('Lexicon: while somebody writes nothing is sent', s.sent, []);
hidden();
for (let n = 0; n < 200 && !s.sent.includes('PUT review'); n += 1) await new Promise((r) => setTimeout(r, 25));
delete globalThis.window; delete globalThis.document;
const nowIn = await inPart();
check('Lexicon: after the quiet the part of the layer that builds on it is made again, and only that', s.sent, ['PUT review']);
check('Lexicon: the assistant gets the new fingerprint of the entry, the tower itself is the same', [nowIn[0] !== wasIn[0], nowIn[0] === (await M.targetsOf({}, world, 'orbis')).others[entryId].print, nowIn[1] === wasIn[1], markOf() !== wasMark], [true, true, true, true]);
/* The same when nobody's browser saw it: at the next opening of the layer. */
mem.libs.get(lexicon).rev += 1;
s.sent.length = 0;
await M.ensureAiSnapshot({}, 'area', world, [0]);
check('Lexicon: changed elsewhere, it is found when the layer is opened', s.sent, ['PUT review']);
s.closed.add(lexicon);
mem.libs.get(lexicon).rev += 1;
s.sent.length = 0;
await M.ensureAiSnapshot({}, 'area', world, [0]);
check('Lexicon: who may not read it does not build the part again and again', s.sent, []);
s.closed.clear();
await M.ensureAiSnapshot({}, 'area', world, [0]);
mem.libs.get(lexicon).areaId = 'area';
let readable = false;
try { await M.open(keyOfLink, M.snapshotAad(world), link.reviews.get(world).sealed); readable = true; } catch { /* as it should be */ }
check('review part: does not open as a snapshot', readable, false);
/* SOMEBODY LEFT: the area has a new key, the one of the link still lies under the old. */
s.epoch = 2;
areas.set(2, new Uint8Array(32).fill(2));
s.leads = false;
s.sent.length = 0;
const old_ = link.reviews.get(world);
await M.ensureAiSnapshot({}, 'area', world, [0]);
check('somebody left: a writer brings nothing under the old key, no snapshot and no review part', [s.sent, link.reviews.get(world) === old_, (await M.refreshAiAccess({}, 'area', { all: true }))], [[], true, { refreshed: 0, failed: 0 }]);
s.leads = true;
const secretWas = await M.aiSecretOf({}, 'area', (await list()).accesses[0]);
await M.ensureAiSnapshot({}, 'area', world, [0]);
const newKey = await M.accessKey({}, 'area', (await list()).accesses[0]);
check('somebody left: a leader\'s browser makes the new key by itself, then the review part', s.sent, ['POST renew', 'PUT review']);
check('somebody left: another key, the same secret - every connection goes on', [b64(newKey) !== b64(keyOfLink), await M.aiSecretOf({}, 'area', (await list()).accesses[0]) === secretWas], [true, true]);
let oldOpens = false;
try { await M.open(keyOfLink, M.partAad(world), link.reviews.get(world).sealed); oldOpens = true; } catch { /* as it should be */ }
check('somebody left: the new part does not open with the key they know; for who stayed it holds both epochs',
  [oldOpens, /:e2(:r[0-9a-f]{16})?:f1$/.test(markOf()), JSON.parse(gunzipSync(await M.open(newKey, M.partAad(world), link.reviews.get(world).sealed)).toString()).keys.length], [false, true, 2]);

const before = new Set(link.texts.get(world).keys());
s.sent.length = 0;
await M.importInto(world, [JSON.stringify({
  format: 'recreatio/orbis-region', version: 1, part: 'orbis', collection: 'motion', region: { name: 'mechanics' },
  towers: [{
    name: 'weight', title: 'Weight', slides: [{ name: 'a', text: 'Weight is a force.' }], entrances: [{ name: 'e', needs: [] }], groups: [{ name: 'g', title: 'Weight' }],
    questions: [{ name: 'q', groups: ['g'], ask: { form: 'one', prompt: 'Weight is …', options: ['a force', 'a mass'], correct: 0 }, mistakes: [{ answer: 'a mass', loses: { g: 80 } }] }]
  }]
})]);
const changed = await M.refreshAiAccess({}, 'area');
const after = new Set(link.texts.get(world).keys());
check('AI access: after a change in one region only its piece is sent', [changed.failed, s.sent.filter((x) => x === 'PUT text/#').length, [...before].every((h) => after.has(h)), after.size - before.size], [0, 1, true, 1]);
check('a link can name Orbis like the others', (await M.aiCollections()).map((r) => M.aiPartKind(r)).sort(), ['knowledge', 'orbis']);
s.on = false;
check('but not while the service does not give it to assistants', (await M.aiCollections()).map((r) => M.aiPartKind(r)), ['knowledge']);
s.on = true;
check('who else reads this world: links none of my connections uses are counted', await M.readersOfArea('area'), { names: [], links: 1 });

/* What the snapshots of the other parts are stays as it was (app-ai-snapshot-check measures their shape). */
const sources = readFileSync(`${APP}aiAccess/aiSnapshot.ts`, 'utf8') + readFileSync(`${APP}aiAccess/snapshotFormat.ts`, 'utf8');
check('present snapshots know nothing of the review log', /review(Key|Part|Record|Mark)|slotKey/.test(sources), false);
console.warn = warn;
globalThis.fetch = realFetch; // the harness talks to its browser with it

/* -- 2. The page -------------------------------------------------------------------------------------------------------------- */

if (findBrowser() === null) {
  const allowed = process.env.NO_BROWSER === '1';
  console.log(allowed ? 'SKIP the page: no browser' : 'FAIL no browser');
  rmSync(out, { recursive: true, force: true });
  process.exit(failed > 0 || !allowed ? 1 : 0);
}
const pageEntry = join(out, 'page.tsx');
writeFileSync(join(out, 'me.js'), `export const useWho = () => ({ id: 'me' });
const me = { ring: {}, person: { id: 'role-me' }, roles: [], names: new Map([['role-me', 'Ala']]) };
export const useMe = () => me;`);
writeFileSync(pageEntry, `// @ts-nocheck
import { createRoot } from 'react-dom/client';
import '${APP}styles/base.css';
import '${APP}ui/ui.css';
import { UiHosts } from '${APP}ui/dialogs';
import ReviewLog from '${APP}review/ReviewLog';
import AfterImport from '${APP}review/AfterImport';
import { loadReview, reviewKeys, addNote, changeHolds, slotOf } from '${APP}review/reviewKeys';
import { targetsOf } from '${APP}review/targets';
import { printsOf } from '${APP}review/reviewRecord';
import { seed } from '${seedFile}';
const q = new URLSearchParams(location.search);
const scene = q.get('scene') ?? 'full';
document.documentElement.dataset.mode = q.get('mode') ?? 'light';
globalThis.__recreatioI18n.app = document.documentElement.lang = q.get('lang') ?? 'en';
const lexicon = '${lexicon}';
const mem = globalThis.__mem;
mem.libs.set(lexicon, { libraryId: lexicon, areaId: 'area', name: 'Words', kind: 'knowledge', writes: true, entries: new Map(), list: [{ id: '${entryId}', kind: 'term', data: { _ref: 'physics/inertia', title: 'Inertia' } }] });
/** What somebody else did, in their name. */
const as = async (actor, roleId, client, work) => {
  const s = mem.review, n = s.notes.length, me = s.me;
  s.me = roleId;
  await work();
  s.me = me;
  for (const x of s.notes.slice(n)) x.actor = actor;
  for (const holds of s.holds.values()) for (const h of holds.values()) if (h.roleId === roleId) { h.actor = actor; h.client = client; }
};
(async () => {
  const world = await seed(lexicon);
  if (scene !== 'empty' && scene !== 'off') {
    const keys = await reviewKeys({}, 'area', world, await loadReview(world));
    const set = await targetsOf({}, world, 'orbis');
    const others = (id) => set.others[id]?.print;
    const [w, a, b] = set.targets;
    await as('ai', 'bot', 'Claude', async () => {
      await addNote(keys, world, { v: 1, kind: 'check', result: 'changes', targets: [a.id], names: [a.name], text: 'The second question gives its answer away. A new version is ready.', by: { name: 'Claude', model: 'opus' }, prints: printsOf([a], others) });
      await changeHolds(world, 'take', [await slotOf(keys.slotKey, a.id)]);
      await changeHolds(world, 'waiting', [await slotOf(keys.slotKey, a.id)]);
    });
    await as('human', 'other', null, async () => {
      await changeHolds(world, 'take', [await slotOf(keys.slotKey, b.id)]);
      await addNote(keys, world, { v: 1, kind: 'message', text: 'I look at this one.', targets: [b.id], names: [b.name], by: { name: 'The owner' } });
    });
    await addNote(keys, world, { v: 1, kind: 'check', result: 'good', targets: [w.id], names: [w.name], text: '', by: { name: 'Mallory' }, prints: { [w.id]: 'before' } });
  } else await loadReview(world);
  if (scene === 'reader') mem.review.writes = mem.review.leads = false;
  mem.review.names.set('other', 'Ola');
  for (const n of mem.review.notes) if (n.actor === 'ai') n.client = 'Claude';
  if (scene === 'lost') for (const keys of mem.review.keys.values()) for (const epoch of keys.keys()) keys.set(epoch, 'UkUB');
  if (scene === 'off') mem.review.on = false;
  globalThis.__world = world;
  createRoot(document.getElementById('root')).render(<>{scene === 'after' ? <AfterImport libraryId={world} /> : <ReviewLog libraryId={world} kind="orbis" />}<UiHosts /></>);
})().catch((e) => { document.body.textContent = 'SEED FAILED ' + (e?.stack ?? e); console.error(e); });
`);
const html = await buildPage(out, 'review', pageEntry, {
  lang: 'en', body: 'margin:0;padding:12px',
  setup: (b) => {
    reviewAnswer(written, APP)(b);
    b.onResolve({ filter: /core\/me$/ }, (a) => (/\/app\/review$/.test(a.resolveDir.replace(/\\/g, '/')) ? { path: join(out, 'me.js') } : undefined));
  }
});

/* The two pages where the right is given: the consent page and Account → AI access, over fakes that write down what they are asked. */
const fakes = {
  area: `export const loadAreas = async () => ({ areas: [{ areaId: 'a1', name: 'School', parentAreaId: null, myLevel: 'admin', personal: false }] });`,
  ringOf: `export const keysFor = async () => ({ ring: {} }); export const forgetKeys = () => undefined;`,
  library: `export const openLibraries = async (_ring, rows) => rows;`,
  reviewKeys: `export const reviewFeature = async () => new URLSearchParams(location.search).get('service') !== 'old';`,
  Unlock: `export const Unlock = () => null;`,
  AreaPick: `export const AreaPick = () => null;`,
  crumbTrail: `export const useCrumbs = () => undefined;`,
  aiAccess: `const asked = (globalThis.__asked = []);
const rows = [{ libraryId: 'l1', areaId: 'a1', name: 'Motion', kind: 'orbis' }];
const link = (id) => ({ id, works: true, tokenSealed: 'x', wholeArea: true, expiresAt: '2027-03-01T00:00:00Z', parts: [{ libraryId: 'l1', kind: 'orbis', madeFrom: '1.1', madeAt: '2026-12-29T07:00:00Z', fresh: true }] });
let may = false;
export const aiCollections = async () => rows;
export const aiPartKind = (r) => r.kind;
export const loadConnectRequest = async (id) => ({ id, client: 'Claude', redirectHost: 'claude.example' });
export const loadAiAccess = async () => ({ leads: true, accesses: [link('k1'), link('k2')] });
export const aiSecretOf = async (_ring, _area, row) => 'secret-' + row.id;
export const approveConnect = async (id, secrets, review) => { asked.push(['approve', secrets, review]); return { redirect: '#/done' }; };
export const denyConnect = async () => ({ redirect: '#/no' });
export const createAiAccess = async () => ({ id: 'k3' });
export const refreshAiAccess = async (_ring, area, only) => { asked.push(['prepare', area, only.accessId]); return { refreshed: 1, failed: 0 }; };
export const loadMcpConnections = async () => ({ connections: [{ id: 'c1', client: 'Claude', createdAt: '2026-12-01T00:00:00Z', expiresAt: '2027-12-01T00:00:00Z', lastUsedAt: null, max: 50,
  areas: [{ accessId: 'k1', areaId: 'a1', areaName: 'School', status: 'ok', expiresAt: '2027-03-01T00:00:00Z', wholeArea: true, mayReview: may }] }] });
export const setMcpReview = async (id, access, allowed) => { may = allowed; asked.push(['right', id, access, allowed]); };
export const AI_BUILD_EVENT = 'build', aiBuildOf = () => null;
export const mcpUrl = () => 'https://example.org/mcp';
export const addMcpArea = async () => undefined, bestAreaLink = () => null, ensureAreaLink = async () => ({ secret: null }), extendAiAccess = async () => ({}), removeMcpArea = async () => undefined, revokeMcpConnection = async () => undefined;`
};
for (const [name, text] of Object.entries(fakes)) writeFileSync(join(out, `fake-${name}.js`), text);
const consentEntry = join(out, 'consent.tsx');
writeFileSync(consentEntry, `// @ts-nocheck
import { createRoot } from 'react-dom/client';
import '${APP}styles/base.css';
import '${APP}ui/ui.css';
import { UiHosts } from '${APP}ui/dialogs';
import { AiConnect } from '${APP}aiAccess/AiConnect';
import { AiConnectionsPage } from '${APP}aiAccess/AiConnections';
import { AlsoReadsWorld } from '${APP}aiAccess/AlsoReadsWorld';
const q = new URLSearchParams(location.search);
globalThis.__recreatioI18n.app = document.documentElement.lang = q.get('lang') ?? 'en';
const who = { id: 'me' };
createRoot(document.getElementById('root')).render(<>{q.get('page') === 'world' ? <><p>THE WORLD</p><AlsoReadsWorld areaId="a1" /></> : q.get('page') === 'account' ? <AiConnectionsPage who={who} /> : <AiConnect grantId="g1" who={who} />}<UiHosts /></>);
`);
const consent = await buildPage(out, 'consent', consentEntry, {
  lang: 'en', body: 'margin:0;padding:12px',
  setup: (b) => b.onResolve({ filter: /\/(area|ringOf|library|reviewKeys|Unlock|AreaPick|crumbTrail|aiAccess)$/ }, (a) =>
    (/\/app\/aiAccess$/.test(a.resolveDir.replace(/\\/g, '/')) ? { path: join(out, `fake-${a.path.split('/').at(-1)}.js`) } : undefined))
});
let api = await launch({ page: html, width: 390, height: 844 });
if (shots !== undefined) mkdirSync(resolve(shots), { recursive: true });
const PROBE = `(() => {
  const root = document.body;
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.closest('details:not([open]) > :not(summary)') === null; };
  const touch = [...root.querySelectorAll('button, a[href], select, input:not([type=checkbox]), textarea, summary')].filter(seen);
  return {
    wide: document.documentElement.scrollWidth > window.innerWidth + 1,
    small: touch.filter((e) => e.getBoundingClientRect().height < 43).map((e) => e.tagName + ' ' + (e.textContent || '').slice(0, 30)),
    unnamed: [...root.querySelectorAll('select, input, textarea')].filter((e) => seen(e) && !e.closest('label') && !e.getAttribute('aria-label')).length,
    keys: (root.innerText.match(/\\breview\\.[a-zA-Z0-9_.-]+/g) || []),
    text: root.innerText
  };
})()`;
const has = (selector) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const says = (words) => `document.body.innerText.includes(${JSON.stringify(words)})`;
/** The first visible button with these words. */
const press = (words) => api.eval(`[...document.querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(words)} && b.offsetParent !== null).click()`);
const type = (selector, text) => api.eval(`(() => {
  const e = document.querySelector(${JSON.stringify(selector)});
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, ${JSON.stringify(text)});
  e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
})()`);
const send = () => api.eval(`document.querySelector('.rvl-form button[type=submit]').click()`);
const LOG = has('[data-review=log]');
async function look(name, open, wait, words, then_ = null) {
  const had = api.problems.length;
  await api.open(open, 200);
  const there = await api.until(wait, 15000);
  if (there && then_ !== null) await then_();
  const found = await api.eval(PROBE);
  check(`${name}: rendered`, [there, words.filter((w) => !found.text.includes(w))], [true, []]);
  if (!there) console.error(found.text.slice(0, 800));
  check(`${name}: nothing wider than the screen, targets 44 px, fields named, no bare keys, no errors`, [found.wide, found.small, found.unnamed, found.keys, api.problems.slice(had)], [false, [], 0, [], []]);
  if (shots !== undefined) await api.shot(join(resolve(shots), `${name}.png`));
}
try {
  await api.size(390, 844, true);
  await look('page-empty', 'scene=empty', LOG, ['Never checked', 'Nothing has been written yet.']);
  await look('page-off', 'scene=off', says('not available yet'), ['the service has to be updated first']);
  await look('page-full', 'scene=full', LOG, ['Waiting for import', 'Go to the import', 'A new version by Claude is ready', 'Changed since the last check', 'should be changed', 'I look at this one.', 'assistant, opus']);
  check('page: who wrote says the service, never the record', await api.eval(`[...document.querySelectorAll('.rvl-records .rvl-head strong')].map((x) => x.textContent)`), ['Ala', 'Ola', 'Claude']);
  check('page: a name out of a record stands nowhere', await api.eval(`/Mallory|The owner/.test(document.body.innerText)`), false);
  await look('page-lost', 'scene=lost', says('cannot be opened yet'), ['Written into the log.'].slice(1), async () => {
    await press('Begin the log anew');
    await api.until(says('Begin the review log with a new key?'));
    await press('Begin anew');
    await api.until(LOG);
  });
  check('page: begun anew by who leads', await api.eval(LOG));
  await look('page-full-again', 'scene=full', LOG, ['Waiting for import']);
  check('page: the way to the import of this world', await api.eval(`document.querySelector('.rvl a.wk-btn').getAttribute('href').endsWith('/' + globalThis.__world + '/author/import')`));
  await look('page-check', 'scene=full', LOG, ['The check is recorded.', 'All fine now.'], async () => {
    await press('Record a check');
    await api.until(has('.rvl-form select'));
    await type('.rvl-form select', 'good');
    await type('.rvl-form textarea', 'All fine now.');
    await send();
    await api.until(says('The check is recorded.'));
    await api.until(says('All fine now.'));
  });
  await look('page-imported', 'scene=full', LOG, ['1 reservation marked as imported.'], async () => { await press('It is imported'); await api.until(says('marked as imported.')); });
  check('page: and the reservation says so', await api.eval(`[...globalThis.__mem.review.holds.get(globalThis.__world).values()].map((h) => h.state).sort().join()`), 'imported,taken');
  await look('page-answer', 'scene=full', LOG, ['Written into the log.', 'Thank you.', 'To '], async () => {
    await press('Answer');
    await api.until(has('.rvl-form textarea'));
    await type('.rvl-form textarea', 'Thank you.');
    await send();
    await api.until(says('Written into the log.'));
    await api.until(says('Thank you.'));
  });
  await look('page-reader', 'scene=reader', LOG, ['You can read the log.']);
  check('page: who only reads has nothing to press', await api.eval(`document.querySelectorAll('.rvl button').length`), 0);
  await look('after-import', 'scene=after', has('[data-review=after-import]'), ['1 reservation marked as imported.'], async () => { await press('Mark as imported'); await api.until(says('marked as imported.')); });
  await api.size(320, 640, true);
  await look('narrow-de', 'scene=full&lang=de&mode=dark', LOG, ['Wartet auf den Import', 'Zum Import'], async () => { await press('Prüfung eintragen'); await api.until(has('.rvl-form')); });
  await look('narrow-pl', 'scene=full&lang=pl', LOG, ['Czeka na import', 'Przejdź do importu']);
  await api.close();
  api = await launch({ page: consent, width: 390, height: 844 });
  await api.size(390, 844, true);
  const BOXES = `[...document.querySelectorAll('input[type=checkbox]')].map((x) => x.checked)`;
  const tap = (at) => api.eval(`document.querySelectorAll('input[type=checkbox]')[${at}].click()`);
  const open = async (at) => { await api.open(at, 200); return api.until(has('input[type=checkbox]'), 15000); };
  await open('page=consent');
  await api.until(`document.querySelectorAll('input[type=checkbox]').length === 2`);
  await tap(0);
  await api.until(`document.querySelectorAll('input[type=checkbox]').length === 3`);
  check('consent: the right is asked only for a chosen link, and is off', await api.eval(BOXES), [true, false, false]);
  check('consent: it says that the whole log goes to the provider, with names and messages', await api.eval(says('It also reads the whole review log, with the names and messages in it, and what it reads goes to its provider.')));
  if (shots !== undefined) await api.shot(join(resolve(shots), 'consent.png'));
  await press('Allow');
  await api.until('globalThis.__asked.length > 0');
  check('consent: agreeing without the tick gives nothing more than reading', await api.eval('globalThis.__asked'), [['approve', ['secret-k1'], []]]);
  await open('page=consent&again=1');
  await tap(0);
  await api.until(`document.querySelectorAll('input[type=checkbox]').length === 3`);
  await tap(1);
  await tap(2);
  await press('Allow');
  await api.until('globalThis.__asked.length > 1');
  check('consent: the tick counts for its link alone, and the data is made after it', await api.eval('globalThis.__asked'), [['approve', ['secret-k1', 'secret-k2'], ['secret-k1']], ['prepare', 'a1', 'k1']]);
  await open('page=consent&service=old');
  await tap(0);
  check('consent: a service without the log is not offered it', await api.eval(BOXES), [true, false]);
  await open('page=account');
  await api.until(`document.querySelectorAll('input[type=checkbox]').length === 1`);
  const off = await api.eval(BOXES);
  if (shots !== undefined) await api.shot(join(resolve(shots), 'account.png'));
  await tap(0);
  await api.until(`globalThis.__asked.length > 1 && document.querySelector('input[type=checkbox]').checked`);
  await api.until(`!document.querySelector('input[type=checkbox]').disabled`);
  await tap(0);
  await api.until(`globalThis.__asked.length > 2 && !document.querySelector('input[type=checkbox]').checked`);
  check('account: off at first, given and taken back per area', [off, await api.eval('globalThis.__asked')], [[false], [['right', 'c1', 'k1', true], ['prepare', 'a1', 'k1'], ['right', 'c1', 'k1', false]]]);
  await open('page=account&service=old');
  check('account: a service without the log shows no switch', await api.eval(`document.querySelectorAll('input[type=checkbox]').length`), 0);
  const READS = has('[data-ai=also-reads]');
  await api.open('page=world', 200);
  check('a first world in a shared area: who else reads it, by name, with the way to the account', [await api.until(READS), await api.eval(says('Assistants with access to the whole group also read this world: Claude, 1 AI access link.')), await api.eval(`document.querySelector('[data-ai] a').getAttribute('href').endsWith('/account/dostep-ai')`)], [true, true, true]);
  if (shots !== undefined) await api.shot(join(resolve(shots), 'also-reads.png'));
  await press('Understood');
  const gone = !(await api.eval(READS));
  await api.open('page=world&again=1', 200);
  await new Promise((r) => setTimeout(r, 400));
  check('and once confirmed it does not come again', [gone, await api.eval(says('THE WORLD')), await api.eval(READS)], [true, true, false]);
  await api.size(320, 640, true);
  for (const lang of ['de', 'pl']) for (const at of ['consent', 'account']) {
    await open(`page=${at}&lang=${lang}`);
    if (at === 'consent') await tap(0);
    const found = await api.eval(PROBE);
    check(`${at} in ${lang}, 320 px: fits, no bare keys`, [found.wide, (found.text.match(/\baiAccess\.[\w.]+/g) ?? [])], [false, []]);
    if (shots !== undefined) await api.shot(join(resolve(shots), `${at}-${lang}.png`));
  }
} finally { await api.close(); }

rmSync(out, { recursive: true, force: true });
console.log(failed === 0 ? `\napp-review-check: ${passed} ok` : `\napp-review-check: ${failed} failed, ${passed} ok`);
process.exit(failed === 0 ? 0 : 1);
