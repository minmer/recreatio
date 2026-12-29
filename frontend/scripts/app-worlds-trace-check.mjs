/**
 * 2026-12-26 — NO TRACE OF AN ADDITION WITH ITS HOME (documentation/COGITA-WORLDS.md, 4a; `worlds/homeGuard.ts`, `worlds/joinedLearner.ts`).
 * Whoever reads a home and not its addition — a pupil, a teacher with the key of the home's area — sees a complete world and nothing of the
 * other one. Everything the addition contains carries a mark here ("zq…"), so that a trace is found by its letters, too.
 *   1. the learner: every public method of `Learner` is decided in `JoinedLearner`, and every field of an answer, a place and a run by name
 *   2. the guard by itself: each sort of place an answer can come from, each field, each value, with things of the home and of the addition
 *   3. every sort of record goes through the joined learner, the service stores it, and the batches of the home are opened with the key of its
 *      area AND with the learner's own: no id, no name, no word of the addition; and exactly the records a learner of the home alone leaves
 *      by the same doing; the reminder ("due") says what the home alone says
 *   4. what was won stays: the home by itself shows every tower of the home as the joined view does, the addition its own; what was learned
 *      in either alone is there in both; nothing of the learner's own file is lost
 *   5. what the home gives to others — export, setup for AI, index, height map, world check, cards — is to the letter the same with an
 *      addition open and joined beside it
 *   6. any other world, not only an addition: what it proves here (`covers`) wins towers, and the learner values — which the class opens — say
 *      nothing that the answers given here do not say
 *
 *   node scripts/app-worlds-trace-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { madeUpWorld, withSeededIds } from './lib/madeUpWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-worlds-trace-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const API = 'http://trace.test';
const stub = join(workspace, 'idb.ts').replace(/\\/g, '/');
await writeFile(stub, `
export const STORES = ['library', 'outbox', 'progress', 'offline'] as const;
export const COPY_STORES = ['copies', 'copyIndex', 'files'] as const;
export type StoreName = string;
const disk = new Map<string, unknown>();
const at = (s: string, key: string) => s + '|' + key;
export const idbGet = async <T>(s: string, key: string): Promise<T | null> => (disk.has(at(s, key)) ? structuredClone(disk.get(at(s, key))) as T : null);
export async function idbPut(s: string, key: string, value: unknown): Promise<boolean> { disk.set(at(s, key), structuredClone(value)); return true; }
export async function idbUpdate(s: string, key: string, change: (had: unknown) => unknown): Promise<boolean> { const had = disk.get(at(s, key)); const value = change(had === undefined ? null : structuredClone(had)); if (value === undefined) disk.delete(at(s, key)); else disk.set(at(s, key), structuredClone(value)); return true; }
export async function idbDelete(s: string, key: string): Promise<void> { disk.delete(at(s, key)); }
export async function idbKeys(s: string, prefix = ''): Promise<string[]> { return [...disk.keys()].filter((k) => k.startsWith(at(s, prefix))).map((k) => k.slice(s.length + 1)); }
export async function idbClear(s: string): Promise<void> { for (const k of [...disk.keys()]) if (k.startsWith(s + '|')) disk.delete(k); }
export async function idbForget(...all: readonly string[]): Promise<void> { for (const s of all) await idbClear(s); }
`);
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/worlds/joined';
export * from '${app}cogita/worlds/joinedLearner';
export * from '${app}cogita/worlds/homeGuard';
export { noteAdditions, saveHome } from '${app}cogita/worlds/home';
export { readNear } from '${app}cogita/worlds/near';
export { baseWorldOf, heightMapOf } from '${app}cogita/worlds/heightMap';
export { loadSources } from '${app}cogita/sources';
export { memoryBase } from '${app}cogita/memoryBase';
export { exportCourse, exportSetup } from '${app}cogita/json';
export { worldChecks } from '${app}cogita/worldChecks';
export { CogitaLibrary } from '${app}cogita/store';
export { Learner, openForArea, openOwn } from '${app}cogita/learn';
export { exportProgress } from '${app}cogita/progressJson';
export { learnerModel } from '${app}cogita/worldmap/learnerTowers';
export { linesOf } from '${app}cogita/worldmap/wmLines';
export { effectiveWorldFor } from '${app}cogita/worldmap/wmReview';
export { byItself, toStore, gaveOf, readModelSettings, spacingSign, towerWrites } from '${app}cogita/worldmap/model';
export { readRegions, writesOf } from '${app}cogita/worldmap/play/playModel';
export { newWrapPair } from '${app}core/crypto';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) },
  plugins: [{ name: 'idb', setup(b) { b.onResolve({ filter: /[\\/]idb$/ }, () => ({ path: stub })); } }]
});
globalThis.BroadcastChannel = undefined;

/* -- The service ------------------------------------------------------------------------------------------------------------------------- */

const LATEST = new Set(['position', 'values', 'suspend']);
const service = { rows: [], due: [], last: 0 };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const stamp = () => { service.last = Math.max(service.last + 1, Date.now()); return new Date(service.last).toISOString(); };
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input)), path = url.pathname, q = url.searchParams, method = init.method ?? 'GET';
  assert.equal(url.origin, API, `refused: ${url.href}`);
  if (path === '/workspace/learn/features') return json({ run: true });
  if (path.startsWith('/workspace/learn/due')) { service.due.push(JSON.parse(init.body)); return json({ ok: true }); }
  if (path === '/workspace/learn/batches' && method === 'POST') {
    const { batches } = JSON.parse(init.body);
    for (const b of batches) {
      if (LATEST.has(b.kind)) service.rows = service.rows.filter((r) => !(r.holderRoleId === b.holderRoleId && r.libraryId === b.libraryId && r.areaId === b.areaId && r.kind === b.kind));
      service.rows.push({ ...b, createdAt: stamp() });
    }
    return json({ stored: batches.map((b) => b.batchId) });
  }
  if (path === '/workspace/learn/batches') {
    const kinds = q.get('kinds')?.split(','), since = q.get('since');
    const rows = service.rows.filter((r) => r.libraryId === q.get('libraryId') && r.holderRoleId === service.who && (kinds === undefined || kinds.includes(r.kind)) && (since === null || Date.parse(r.createdAt) >= Date.parse(since) - 2000));
    return json({ now: stamp(), forArea: false, more: false, next: null, batches: rows.map((r) => ({ batchId: r.batchId, libraryId: r.libraryId, areaId: r.areaId, holderRoleId: r.holderRoleId, holderSeatId: null, kind: r.kind, sealed: r.sealed, key: r.keyForHolder, createdAt: r.createdAt, areaEpoch: null })) });
  }
  return json({ error: `unexpected ${method} ${path}` }, 404);
};

const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);
await rm(workspace, { recursive: true, force: true });
let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };

/* -- 1. Nothing undecided ------------------------------------------------------------------------------------------------------------------ */
{
  const source = async (file) => ts.createSourceFile(file, await readFile(join(process.cwd(), 'src/app/cogita', file), 'utf8'), ts.ScriptTarget.Latest, true);
  const classOf = (sf, name) => { let found; const see = (n) => { if (ts.isClassDeclaration(n) && n.name?.text === name) found = n; else ts.forEachChild(n, see); }; see(sf); return found ?? assert.fail(name); };
  const hidden = (x) => (ts.getCombinedModifierFlags(x) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) !== 0;
  const worked = (c) => c.members.filter((x) => (ts.isMethodDeclaration(x) || ts.isGetAccessorDeclaration(x)) && !hidden(x)).map((x) => x.name.getText());
  const learn = await source('learn.ts');
  /* These only read the joined progress; `progress` itself is the picture made of both (`take`), never sent from there. */
  const READS = ['marks', 'spacing', 'progress'];
  const inBase = worked(classOf(learn, 'Learner')), here = new Set(worked(classOf(await source('worlds/joinedLearner.ts'), 'JoinedLearner')));
  assert.deepEqual(inBase.filter((n) => !here.has(n) && !READS.includes(n)), [], 'a new method of Learner: decide in worlds/joinedLearner.ts to which base it writes');
  const fieldsOf = (sf, name) => { let out; const see = (n) => { if (ts.isInterfaceDeclaration(n) && n.name.text === name) out = n.members.map((x) => x.name.getText()); else ts.forEachChild(n, see); }; see(sf); return out ?? assert.fail(name); };
  assert.deepEqual(fieldsOf(learn, 'AnswerRecord').sort(), ['about', 'at', 'branch', 'correctness', 'direction', 'fingerprint', 'given', 'hints', 'id', 'key', 'lead', 'ms', 'params', 'question', 'seed', 'tags', 'via', 'weight'], 'a new field of an answer: decide in worlds/homeGuard.ts (homeExtras, homeAnswer)');
  assert.deepEqual(fieldsOf(learn, 'FlowPosition').filter((f) => !['path', 'ways', 'picture'].includes(f)).sort(), ['at', 'bench', 'calc', 'chapters', 'done', 'flow', 'goals', 'inside', 'ref', 'reset', 'sig', 'step', 'took', 'tookFrom', 'visited'], 'a new field of a place: it goes to the addition until PLACE_KEYS (worlds/homeGuard.ts) says otherwise');
  assert.deepEqual(fieldsOf(await source('worldmap/wmRuns.ts'), 'RunRecord').sort(), ['afterCorrection', 'attempts', 'cards', 'finishedAt', 'firstTry', 'id', 'laterRight', 'participants', 'place', 'startedAt'], 'a new field of a run: RUN_KEYS (worlds/homeGuard.ts)');
  ok(`every one of the ${inBase.length} public methods of the learner is decided, every field of an answer, a place and a run is known`);
}

/* -- The two worlds ----------------------------------------------------------------------------------------------------------------------- */

const HOME = '00000000-0000-4000-8000-00000000000a', ADD = '00000000-0000-4000-8000-00000000000b';
let seed = 21;
const baseOf = async (doc, id) => { const b = await withSeededIds(seed++, () => m.memoryBase(doc, { libraryId: id, areaId: `area-${id.slice(-1)}` })); assert.ok(!('error' in b), b.error); return b.lib; };
const H = madeUpWorld({ seed: 7, name: 'The open book', handle: 'home', prefix: 'home', towers: 12, questions: 36 });
const homeDoc = structuredClone(H.doc);
const tagged = homeDoc.entities.find((e) => e.ref === '@home/q3');
tagged.data.mistakes = [{ tag: 'sign', text: 'The sign' }];
const home = await baseOf(homeDoc, HOME);
const A = madeUpWorld({ seed: 8, name: 'zqClosed', handle: 'zqclosed', prefix: 'zqadd', towers: 6, questions: 18, regions: 1, worlds: [{ id: HOME, handle: 'home', name: 'Home' }], outer: [{ handle: 'home', towers: H.facts.towers.slice(0, 5), questions: [], needs: 0.6 }] });
/* Every word of the addition that names something carries the mark. */
const marked = JSON.parse(JSON.stringify(A.doc).replace(/"id":"(n\d+|end|s\d+|p\d+|t\d+)"/g, '"id":"zq$1"').replace(/"(from|to|start)":"(n\d+|end)"/g, '"$1":"zq$2"'));
marked.entities.push({ ref: '@zqadd/deep', kinds: ['question'], data: { form: 'one', prompt: 'zqdeep about a tower of the home?', about: ['@home/t2'], options: ['a', 'b'], correct: [1] } });
const add = await baseOf(marked, ADD);
await m.saveHome(add, { libraryId: HOME, name: 'Home', handle: 'home' });
add.setSources((await m.loadSources(add, async (ref) => (ref.id === HOME ? home.store : null))).loaded);
assert.equal(m.homeSource(add)?.store.libraryId, HOME);
const parts = { home, addition: add };
const joined = new m.JoinedLibrary(parts);
const h = (n) => (home.byImportRef(`home/${n}`) ?? assert.fail(n)).id, z = (n) => (add.byImportRef(`zqadd/${n}`) ?? assert.fail(n)).id;

const homeOnly = new Set([...home.store.all().map((e) => e.id), HOME]);
const theirs = add.store.all().map((e) => e.id).filter((id) => !homeOnly.has(id));
/** What must not stand in anything the home stores or shows. */
function noTrace(what, text) {
  const low = text.toLowerCase();
  const found = [...theirs.filter((id) => low.includes(id.toLowerCase())), ...(low.includes(ADD) ? [ADD] : []), ...(low.match(/.{0,60}zq.{0,40}/g) ?? [])];
  assert.deepEqual(found, [], `${what} holds a trace of the addition`);
}

/* -- 2. The guard ------------------------------------------------------------------------------------------------------------------------- */
{
  const k = m.homeKnows(parts);
  const has = (id) => id === 'known';
  const via = (v) => m.homeExtras(h('q1'), { via: v }, k, has)?.via;
  const homes = ['placement', 'challenge:run-1', 'repeat:run-2', `battle:${h('t1')}:run-3`, `run:${h('t1')}:run-3`, `fortress:${h('t1')}:run-3`, `talk:${h('t1')}:r`, `episode:${h('ep0')}`, `worksheet:${h('lab0')}`, h('f0')];
  assert.deepEqual(homes.map(via), homes, 'where a question of the home was asked in the home');
  const others = [`battle:${z('t1')}:run-3`, `episode:${z('ep0')}`, `episode:${h('ep0')}:zqs1`, `worksheet:${z('lab0')}`, z('f0'), `challenge:${z('t1')}`, `battle:${h('t1')}:zqn1`, 'something:new', `new:${h('t1')}`, 'zqword', `outer:${h('q1')}`, ADD, `${h('f0')}|zqn1`];
  assert.deepEqual(others.map(via), others.map(() => undefined), 'asked in the addition, or in a way nobody knows');
  const all = { ms: 1200, hints: 1, given: 'That is it', params: { a: 3 }, seed: 'run-1#2', about: [h('t1'), z('t1')], tags: ['sign', 'zqtag'], branch: `${h('f0')}|n1|right`, via: h('f0') };
  assert.deepEqual(m.homeExtras(h('q3'), all, k, has), { ms: 1200, hints: 1, via: h('f0'), given: 'That is it', params: { a: 3 }, seed: 'run-1#2', about: [h('t1')], tags: ['sign'], branch: `${h('f0')}|n1|right` });
  assert.deepEqual(m.homeExtras(h('q1'), { given: `see ${z('t1')}`, params: { x: z('t1') }, seed: 's', branch: `${z('f0')}|zqn1|right`, about: [z('t1')] }, k, has), {});
  assert.deepEqual([m.homeExtras(h('q1'), { lead: 'unknown' }, k, has), m.homeExtras(h('q1'), { lead: 'known' }, k, has)], [null, { lead: 'known' }]);
  const place = (more) => m.isHomePlace({ flow: h('f0'), step: 'n1', visited: ['n0', 'n1'], at: 5, ...more }, k);
  assert.deepEqual([{}, { done: true, goals: [], chapters: ['n0:0'], sig: 'ab12', took: ['n0:1'], tookFrom: 4 }, { ref: 'home/f0' }, { flow: `episode:${h('ep0')}`, step: 's1', visited: [] }, { flow: `worksheet:${h('lab0')}`, step: 't2', visited: ['t1'] }, { flow: `bench:${h('lab0')}`, step: '', visited: [], bench: { sign: 'x', shot: { nodes: [{ id: 'a1', x: 3 }] } } }].map(place), [true, true, true, true, true, true]);
  assert.deepEqual([{ flow: z('f0') }, { step: 'zqn1' }, { visited: ['zqn0'] }, { inside: [{ flow: z('f0'), step: 'n1' }] }, { ref: 'zqadd/f0' }, { flow: '~map' }, { flow: '~goal', step: z('t1') }, { flow: `ways:${h('map')}`, ways: { v: 1, list: [] } }, { flow: 'page:zq', path: 'x' }, { flow: '~picture', picture: 'h1.x' }, { something: 1 }, { flow: `new:${h('f0')}` },
    { flow: `bench:${h('lab0')}`, step: '', visited: [], bench: { sign: 'x', shot: { of: z('t1') } } }].map(place), Array.from({ length: 13 }, () => false));
  const goes = (key, v = 5) => m.valueGoes(key, v, k);
  assert.deepEqual(['~spacing.first', '~spacing.used', '~stack', '~implied.off', '~world.levels', '~rules.measure', `~placed.${h('t1')}`, `~labstage.${h('lab0')}`, `~gave.run-1.${h('t1')}`, `~gave.w0.${h('t1')}`].map((x) => goes(x)), Array.from({ length: 10 }, () => 'home'));
  assert.deepEqual([`~placed.${z('t1')}`, `~labstage.${z('lab0')}`, `~gave.run-1.${z('t1')}`, `~gave.zqn1.${h('t1')}`, `~gave.${z('t1')}.${h('t1')}`, '~rank.r1', '~streak.n', '~chapter.zq', '~award.x', 'gold', 'zqgold', '~new.thing', `~rank.${h('t1')}`, `~unit.${z('t1')}.a`].map((x) => goes(x)), Array.from({ length: 14 }, () => 'addition'));
  assert.deepEqual([goes(`~gave.w0.${h('t1')}`, null), goes(`~gave.f0-abc.${h('t1')}`), goes(`~gave.f.${h('t1')}`), goes(`~gave.w0.${z('t1')}`, null)], ['never', 'never', 'never', 'addition']);
  const run = { id: 'run-9', place: h('t1'), participants: ['me'], startedAt: 1, finishedAt: 2, cards: 3, firstTry: 3, afterCorrection: 0, attempts: 3 };
  assert.deepEqual([run, { ...run, place: z('t1') }, { ...run, participants: ['me', 'you'] }, { ...run, id: z('t1') }, { ...run, group: 'x' }].map((r) => m.isHomeRun(r, k, 'me')), [true, false, false, false, false]);
  assert.deepEqual([m.isHomeKey(h('q1'), k), m.isHomeKey(`${h('q1')}:${z('t1')}`, k), m.isHomeKey(z('deep'), k), m.isHomeKey('~page', k)], [true, false, false, false]);
  ok('the guard: what the home knows by itself goes home; every other place, field, value and run does not');
}

/* -- 3. Every sort of record, stored and opened ----------------------------------------------------------------------------------------------- */

const ids = { me: 'role-learner' };
const pair = await m.newWrapPair(), homeIntake = await m.newWrapPair(), addIntake = await m.newWrapPair();
service.who = ids.me;
const holder = { kind: 'role', roleId: ids.me, wrapPublicKey: pair.publicKey, wrapPrivate: async () => pair.privateKey };
const atHome = { target: { areaId: 'area-a', intake: homeIntake.publicKey }, fallback: null }, atAdd = { target: { areaId: 'area-b', intake: addIntake.publicKey }, fallback: null };
const T0 = Date.now() - 3 * 86_400_000;
const { cards } = await joined.cards('learn'), homeCards = (await home.cards('learn')).cards, addCards = (await add.cards('learn')).cards;
const cardOf = (list, id) => list.find((c) => c.question === id) ?? assert.fail(id);

/** What somebody does in the home; `beside`: and, in the joined view, everything in between with the addition. */
async function doing(one, beside) {
  let t = T0;
  const at = () => (t += 60_000);
  const lead = one.record(cardOf(homeCards, h('q0')), 1, { via: `battle:${h('t0')}:run-1`, ms: 900 }, at()).answer.id;
  one.record(cardOf(homeCards, h('q1')), 1, { lead }, at());
  if (beside) {
    const far = one.record(cardOf(cards, z('q0')), 1, { via: `battle:${z('t0')}:zqrun`, about: [h('t1'), z('t0')], given: 'zqgiven' }, at()).answer.id;
    one.record(cardOf(homeCards, h('q2')), 1, { lead: far }, at());
    one.record(cardOf(cards, z('deep')), 1, { about: [h('t2')], branch: `${z('f0')}|zqn1|right`, tags: ['zqtag'] }, at());
  }
  one.record(cardOf(homeCards, h('q3')), 0.5, { via: beside ? `episode:${z('ep0')}` : undefined, tags: beside ? ['sign', 'zqtag'] : ['sign'], given: 'The first', about: beside ? [h('t3'), z('t1')] : [h('t3')], branch: beside ? `${z('f1')}|zqn1|wrong` : undefined, hints: 1 }, at());
  one.record(cardOf(homeCards, h('q4')), 1, { via: h('f4'), branch: `${h('f4')}|n1|right`, params: { a: 2 }, seed: 'x#1' }, at());
  for (let i = 5; i < 12; i += 1) one.record(cardOf(homeCards, h(`q${i}`)), 1, { via: 'placement' }, at());
  await one.keepPosition({ flow: h('f4'), step: 'end', visited: ['n0', 'n1'], at: at(), done: true });
  await one.keepPosition({ flow: `episode:${h('ep0')}`, step: 's2', visited: ['s1'], at: at() });
  if (beside) {
    await one.keepPosition({ flow: z('f0'), step: 'zqn1', visited: ['zqn0'], at: at() });
    await one.keepPosition({ flow: h('f5'), step: z('f0'), visited: ['n0'], inside: [{ flow: z('f0'), step: 'zqn0' }], at: at() });
    await one.keepPosition({ flow: '~goal', step: z('t3'), visited: [], at: at() });
    await one.keepPosition({ flow: `ways:${home.docs('view')[0].id}`, step: '', visited: [], at: at(), ways: { v: 1, list: [z('t1')] } });
    await one.keepPosition({ flow: '~picture', step: '', visited: [], at: at(), picture: 'h1.zq' });
    one.keepPicture('h1.zqpicture', true);
  }
  await one.keepRun({ id: 'run-1', place: h('t0'), participants: [ids.me], startedAt: T0, finishedAt: T0 + 1000, cards: 1, firstTry: 1, afterCorrection: 0, attempts: 1 });
  if (beside) await one.keepRun({ id: 'zqrun', place: z('t0'), participants: [ids.me], startedAt: T0, finishedAt: T0 + 1000, cards: 1, firstTry: 1, afterCorrection: 0, attempts: 1 });
  await one.keepPlaced({ [h('t6')]: T0, ...(beside ? { [z('t2')]: T0 } : {}) });
  await one.keepModelValues({ [`~gave.w0.${h('t0')}`]: T0, '~rules.measure': T0, '~spacing.used': 7, [`~labstage.${h('lab0')}`]: 2,
    ...(beside ? { [`~gave.w0.${z('t0')}`]: T0, [`~gave.f0.${h('t1')}`]: T0, [`~gave.w0.${h('t9')}`]: null, '~rank.r1': 3, '~rank.r1.since': 0, '~streak.day': 20000, '~streak.n': 4, '~chapter.zqc': T0, [`~labstage.${z('lab0')}`]: 1 } : {}) });
  await one.suspend(h('q8'), true);
  if (beside) {
    await one.suspend(z('q5'), true);
    await one.keepValues({ gold: 5, zqgold: 7 });
    await one.keepAwards({ zqaward: T0 });
    await one.keepUnitDone([`~unit.${z('t1')}.a`], T0);
    await one.takeValues({ zqother: 3 });
  }
  await one.keepStack(12);
  await one.keepImpliedOff(true);
  await one.keepPillar(0.7);
  await one.keepLevels({ levels: 0, rules: [] });
  await one.keepSpacing({ first: 2, growth: 3 });
  await one.keepSpacing(null);
  await one.adopt([
    { id: 'file-1', key: h('q13'), question: h('q13'), direction: '', fingerprint: cardOf(homeCards, h('q13')).fingerprint, at: T0 - 5000, correctness: 1 },
    ...(beside ? [{ id: 'file-2', key: h('q14'), question: h('q14'), direction: '', fingerprint: 'f', at: T0 - 4000, correctness: 1, lead: 'zqlead' }, { id: 'file-3', key: z('q7'), question: z('q7'), direction: '', fingerprint: 'zq', at: T0 - 4000, correctness: 1 }] : [])
  ]);
  if (beside) one.remember([{ id: 'zqkept', key: z('q8'), question: z('q8'), direction: '', fingerprint: '', at: T0, correctness: 1 }]);
  await one.flush();
  await one.sendPositions();
  await new Promise((r) => { setTimeout(r, 60); });
  await one.flush();
}
/** Everything the service holds for this base, opened: by the area's key where there is one, and by the learner. */
async function stored(libraryId, area) {
  const out = [];
  for (const r of service.rows.filter((x) => x.libraryId === libraryId)) {
    const byArea = r.keyForArea === undefined ? null : await m.openForArea(area.privateKey, { ...r, key: r.keyForArea });
    const mine = await m.openOwn(holder, { ...r, key: r.keyForHolder });
    assert.ok(mine !== null);
    if (r.kind !== 'run') assert.deepEqual(byArea, mine, 'the area opens what the learner opens');
    out.push(mine);
  }
  return out;
}
/** Records without ids and moments: what was done. */
const deeds = (bodies) => {
  const at = new Map();
  const answers = bodies.flatMap((b) => b.answers ?? []);
  answers.forEach((a) => at.set(a.id, `${a.question}`));
  const values = bodies.filter((b) => b.kind === 'values').at(-1)?.values ?? {};
  return {
    answers: answers.map(({ id: _i, at: _a, lead, ...a }) => ({ ...a, ...(lead === undefined ? {} : { lead: at.get(lead) }) })).sort((a, b) => a.key.localeCompare(b.key)),
    snapshots: bodies.flatMap((b) => b.snapshots ?? []).map((s) => s.question).sort(),
    places: bodies.flatMap((b) => b.positions ?? []).map(({ at: _a, ...p }) => p).sort((a, b) => a.flow.localeCompare(b.flow)),
    values: Object.fromEntries(Object.entries(values).sort()), suspended: bodies.filter((b) => b.kind === 'suspend').at(-1)?.suspended, runs: bodies.flatMap((b) => b.runs ?? [])
  };
};

const alone = new m.Learner(HOME, holder, atHome.target);
await alone.load();
alone.subscribe(() => undefined);
await doing(alone, false);
await alone.reportDue(homeCards);
const expected = deeds(await stored(HOME, homeIntake));
const dueAlone = service.due.at(-1);
assert.ok(expected.answers.length === 12 && expected.places.length === 2 && expected.runs.length === 1, 'the learner of the home alone leaves records of every sort');

service.rows = []; service.due = [];
/* Another device of the same kind of person: nothing of the one before is known. */
ids.me = 'role-second'; service.who = ids.me; holder.roleId = ids.me;
const both = new m.JoinedLearner(parts, holder);
await Promise.all([both.aim(Promise.resolve(atAdd)), both.aimHome(Promise.resolve(atHome))]);
await both.load();
let heard = 0;
both.subscribe(() => { heard += 1; });
await doing(both, true);
await both.reportDue(cards);

const bodies = await stored(HOME, homeIntake), addBodies = await stored(ADD, addIntake);
noTrace('the batches of the home', JSON.stringify(bodies));
noTrace('the rows of the home as the service sees them', JSON.stringify(service.rows.filter((r) => r.libraryId === HOME).map(({ sealed: _s, keyForArea: _a, keyForHolder: _h, ...r }) => r)));
const left = deeds(bodies);
/* The one difference that may be: what the question was asked by (here: a story of the addition) is not said. */
const same = (d) => ({ ...d, runs: d.runs.map((r) => ({ ...r, participants: [] })) });
assert.deepEqual(same(left), same(expected), 'the home holds what a learner of the home alone would have left there');
const dueHome = service.due.find((d) => d.libraryId === HOME);
assert.deepEqual([dueHome.count, dueHome.due === null], [dueAlone.count, dueAlone.due === null], 'the reminder of the home counts the home');
assert.equal(service.due.filter((d) => d.libraryId === ADD).length, 1);
assert.ok(heard > 0);
ok(`stored with the home: ${bodies.length} batches opened with the key of its area, ${left.answers.length} answers, ${left.places.length} places, ${Object.keys(left.values).length} values, ${left.runs.length} run: no id, name or word of the addition, and exactly what the home alone would hold`);

/* The addition keeps the rest: nothing is lost. */
const there = JSON.stringify(addBodies);
for (const x of [z('q0'), z('deep'), z('f0'), h('f5'), '~goal', 'zqgold', '~award.zqaward', `~placed.${z('t2')}`, '~rank.r1', '~streak.n', '~chapter.zqc', `~gave.w0.${z('t0')}`, 'zqrun', 'file-3', 'zqother', `~unit.${z('t1')}.a`]) assert.ok(there.includes(x), `the addition keeps ${x}`);
assert.ok(!there.includes('h1.zq') && !JSON.stringify(bodies).includes('~picture'), 'a picture of both is stored nowhere');

/* -- 4. What was won stays --------------------------------------------------------------------------------------------------------------------- */
{
  const now = Date.now();
  const model = async (lib, learner) => { const b = await m.baseWorldOf(lib); return m.learnerModel(lib, { world: b.world, lines: m.linesOf(b.world, b.flows) }, b.cards, learner, m.effectiveWorldFor(lib, learner), now).state.towers; };
  const fresh = async (id, areaId) => { const l = new m.Learner(id, holder, { areaId, intake: null }); await l.load(); return l; };
  /* Opened anew: the home's day of the change and its spacing count for both, and yet no tower of the addition falls by it. */
  const both = new m.JoinedLearner(parts, holder);
  await Promise.all([both.aim(Promise.resolve(atAdd)), both.aimHome(Promise.resolve(atHome))]);
  await both.load();
  both.subscribe(() => undefined);
  const won = (t, of) => [...t].filter(([id, x]) => x.conquered && of.store.own(id) !== undefined).map(([id]) => id).sort();
  let homeAlone, addAlone;
  const alike = async (atHome, atAdd) => {
    [homeAlone, addAlone] = [await fresh(HOME, 'area-a'), await fresh(ADD, 'area-b')];
    const [a, b, c] = [await model(home, homeAlone), await model(joined, both), await model(add, addAlone)];
    assert.deepEqual(won(a, home), won(b, home), 'every tower of the home is won in the home alone, too');
    assert.deepEqual(won(c, add).filter((id) => !won(b, add).includes(id)), [], 'and every tower won in the addition alone is won here');
    assert.ok(won(a, home).length >= atHome && won(b, add).length >= atAdd, `${won(a, home).length} and ${won(b, add).length} won`);
    return [won(a, home).length, won(b, add).length];
  };
  /* After three days little still stands; then much is learned in the joined view. */
  await alike(1, 1);
  for (const c of cards) if (![h('q15'), z('q9')].includes(c.question)) both.record(c, 1, {}, now - 60_000);
  await both.flush();
  const count = await alike(4, 3);
  assert.deepEqual([both.progress.suspended.has(h('q8')), both.progress.suspended.has(z('q5')), both.progress.values.gold, both.progress.values['~streak.n'], both.progress.positions.get(h('f4'))?.done, both.progress.runs.size], [true, true, 5, 4, true, 2]);
  /* The home can no longer be read, or is not its home any more: what was won in the addition is won there. */
  {
    const left = new m.CogitaLibrary(add.store, false);
    const c = await model(add, addAlone), d = await model(left, addAlone);
    assert.ok(left.sourceList().length === 0 && won(c, add).length > 0);
    assert.deepEqual(won(c, add).filter((id) => !won(d, add).includes(id)), [], 'without its home the addition keeps every tower won');
  }
  /* What is learned in one of them alone is there in both. */
  const answers = both.progress.answers.size;
  homeAlone.record(cardOf(homeCards, h('q15')), 1, {}, now); await homeAlone.flush();
  addAlone.record(cardOf(addCards, z('q9')), 1, {}, now); await addAlone.flush();
  await both.refresh();
  assert.deepEqual([both.progress.answers.size - answers, both.marks(h('q15')).length, both.marks(z('q9')).length], [2, 1, 1]);
  /* The learner's own file has every answer. */
  const listed = JSON.stringify(m.exportProgress({ libraryId: joined.libraryId, name: '', answers: both.progress.answers.values() }));
  assert.ok(listed.includes(h('q15')) && listed.includes(z('q9')), 'the own file holds the answers of both');
  ok(`what was won stays: the home alone and the addition alone show the same towers won (${count.join(' and ')}); what is learned in either is there in both`);
}

/* -- 5. What the home gives to others ------------------------------------------------------------------------------------------------------------ */
{
  const doc = structuredClone(homeDoc);
  seed = 21;
  const quiet = await baseOf(doc, HOME);
  const near = m.readNear({ libraryId: ADD, areaId: 'y', name: 'zqClosed', open: false }, add.store.all());
  const given = async (lib) => ({
    export: JSON.stringify(m.exportCourse(lib, 'x')), setup: JSON.stringify(await m.exportSetup(lib, 'x')), height: JSON.stringify(await m.heightMapOf(lib)),
    check: JSON.stringify(m.worldChecks(lib, { cards: (await lib.cards('learn')).cards })), cards: JSON.stringify((await lib.cards('learn')).cards), search: JSON.stringify(lib.search('zq').length), counts: JSON.stringify([lib.entities().length, lib.store.all().length, lib.kinds.length])
  });
  const before = await given(quiet);
  m.noteAdditions(HOME, [near]);
  const after = await given(home);
  m.noteAdditions(HOME, []);
  for (const [what, text] of Object.entries(after)) { noTrace(`${what} of the home`, text); if (!['height'].includes(what)) assert.equal(text.replace(/"(at|createdAt|updatedAt|madeAt|made|exportedAt)":"?[^",}]*"?/g, ''), before[what].replace(/"(at|createdAt|updatedAt|madeAt|made|exportedAt)":"?[^",}]*"?/g, ''), `${what} of the home is another one`); }
  /* The addition alone, for somebody who cannot open the home: complete, and it says nothing but its own link. */
  const lone = new m.CogitaLibrary(add.store, false);
  assert.equal((await lone.cards('learn')).cards.length, addCards.length);
  /* The other way round: whoever reads the addition may not read the home. Its height map is made with the home open, and holds only its own towers. */
  assert.ok(add.sourceList().some((x) => x.store.libraryId === HOME));
  const map = await m.heightMapOf(add);
  assert.deepEqual([map.refs.filter((r) => !r.startsWith('zqadd/')), map.ids.length], [[], 6], 'the height map of the addition holds no tower of the home');
  ok('what the home gives to others is the same to the letter with an addition beside it: export, setup for AI, height map, checks, cards, search, counts');
}

/* -- 6. What another world proves here -------------------------------------------------------------------------------------------------------- */
/*
 * Not an addition: any world, also a closed one, whose question "covers" one of this world. What it proves wins towers here, and the map
 * stores marks, ranks and chapters with the learner values — which the class of this world opens, too. Nothing there may say that something
 * was answered elsewhere: the values are exactly those of a learner who gave the same answers here and nothing anywhere else.
 */
{
  const now = Date.now(), OTHER = '00000000-0000-4000-8000-0000000000cc';
  const b = await m.baseWorldOf(home), at = { world: b.world, lines: m.linesOf(b.world, b.flows) };
  const regionsOf = (w) => [...w.regions].filter(([, r]) => r.towers.length > 0).map(([k]) => k);
  /** What the open map does (`useWorldModel.ts`): look, store what is due, until nothing is. */
  const look = async (l, chapters) => {
    let shown;
    for (let round = 0; round < 3; round += 1) {
      const { model: world, state } = m.learnerModel(home, at, b.cards, l, m.effectiveWorldFor(home, l), now);
      const values = l.progress.values, alone = m.byItself(world, state, m.gaveOf(values));
      const read = (s) => m.readRegions({ world, state: s, ranks: m.readModelSettings(undefined).value.ranks, values, now, lang: 'en' });
      const won = [...state.towers].filter(([, t]) => t.phase === 'won').map(([id]) => id);
      const writes = {
        ...m.towerWrites({ world, state, values, sign: m.spacingSign(l.spacing), held: null, refresh: true, alone }), ...m.writesOf(read(alone?.state ?? state)),
        ...m.toStore(world, alone, { ...Object.fromEntries(regionsOf(world).filter((k) => values[`~chapter.${k}`] === undefined && chapters(k, won, world)).map((k) => [`~chapter.${k}`, now])), ...Object.fromEntries(won.filter((id) => values[`~gave.run-1.${id}`] === undefined).map((id) => [`~gave.run-1.${id}`, now])) })
      };
      if (Object.keys(writes).length > 0) await l.keepModelValues(writes);
      shown = { won: won.sort(), ranks: [...read(state).values()].reduce((n, r) => n + r.rank, 0), writes: round === 2 ? Object.keys(writes) : [] };
    }
    await l.flush();
    return shown;
  };
  const visit = async (role, proven) => {
    ids.me = role; service.who = role; holder.roleId = role;
    service.rows = service.rows.filter((r) => r.holderRoleId === role);
    const l = new m.Learner(HOME, holder, atHome.target);
    await l.load();
    l.subscribe(() => undefined);
    if (proven !== null) l.sayBeside({ proven });
    for (const c of homeCards.filter((x) => own.has(x.question))) l.record(c, 1, { via: 'placement' }, now - 3_600_000);
    await l.flush();
    const shown = await look(l, (k, won, world) => world.regions.get(k).towers.every((id) => won.includes(id)));
    const values = deeds(await stored(HOME, homeIntake)).values;
    /* Opened anew, on another device: what was won with the other world's help is still won. */
    const again = new m.Learner(HOME, holder, atHome.target);
    await again.load();
    if (proven !== null) again.sayBeside({ proven });
    const { state } = m.learnerModel(home, at, b.cards, again, m.effectiveWorldFor(home, again), now);
    assert.deepEqual([...state.towers].filter(([, t]) => t.phase === 'won').map(([id]) => id).sort(), shown.won);
    assert.deepEqual(shown.writes, [], 'and then nothing is due any more');
    return { shown, values };
  };
  /* The first questions are answered here; every other one was proved somewhere else. */
  const asked = [...new Set(homeCards.map((c) => c.question))];
  const own = new Set(asked.slice(0, Math.floor(asked.length / 3)));
  const proven = new Map(asked.filter((q) => !own.has(q)).map((q) => [q, [{ at: now - 7_200_000, source: OTHER }]]));
  const aloneHere = await visit('role-alone', null), helped = await visit('role-helped', proven);
  assert.ok(aloneHere.shown.won.length > 0 && helped.shown.won.length > aloneHere.shown.won.length + 2 && helped.shown.ranks > aloneHere.shown.ranks, `${aloneHere.shown.won.length} and ${helped.shown.won.length} won`);
  const plain = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k.startsWith('~gave.') || k.startsWith('~chapter.') || k === '~rules.measure' ? 'moment' : x]));
  assert.deepEqual(plain(helped.values), plain(aloneHere.values), 'the learner values of this world say nothing that its own answers do not say');
  /* A tower that a proof of another world alone still holds: the map knows the learner before it knows what the others say, and must not end it then. */
  {
    ids.me = 'role-held'; service.who = ids.me; holder.roleId = ids.me;
    const l = new m.Learner(HOME, holder, atHome.target);
    await l.load();
    l.subscribe(() => undefined);
    const state = () => { const { model: world, state: st } = m.learnerModel(home, at, b.cards, l, m.effectiveWorldFor(home, l), now); return { world, st }; };
    const { world } = state();
    const id = world.order.find((x) => world.towers.get(x).groups.length >= 3), old = now - 30 * 3_600_000;
    const mine = homeCards.filter((c) => world.towers.get(id).groups.includes(world.cardGroup.get(c.key)));
    for (const c of mine) l.record(c, 1, { via: 'placement' }, old);
    await l.keepModelValues({ '~rules.measure': old - 1000, [`~gave.w1.${id}`]: old + 1000 });
    const writes = () => { const { world: w, st } = state(); return m.towerWrites({ world: w, state: st, values: l.progress.values, sign: null, held: null, refresh: true, alone: m.byItself(w, st, m.gaveOf(l.progress.values)), ends: l.beside?.ready === true }); };
    assert.deepEqual([state().st.towers.get(id).phase, writes()], ['fallen', {}], 'nothing is ended before the others were asked');
    l.sayBeside({ proven: new Map([[mine[0].question, [{ at: now - 12 * 3_600_000, source: OTHER }]]]), ready: true });
    assert.deepEqual([state().st.towers.get(id).phase, writes()], ['won', {}], 'one proof holds it, and it is not marked anew');
    l.sayBeside({ proven: new Map(), ready: true });
    assert.deepEqual(Object.keys(writes()).sort(), [`~gave.f.${id}`, `~gave.w1.${id}`], 'known to be fallen: ended');
  }
  ok(`what another world proves here: ${helped.shown.won.length} towers won instead of ${aloneHere.shown.won.length}, and the key of the class opens the same ${Object.keys(helped.values).length} values as without it`);
}

console.log(`\napp-worlds-trace-check: ${passed} passed`);
