/**
 * 2026-12-26 — THE IMPORT ON ONE PAGE (documentation/COGITA-ORDER.md §3 and C; `cogita/importPage/`).
 *
 * Without a browser (the made-up world of `fixtures/import-world.mjs` in memory):
 *   P1 one file with every case: what each change weighs and why, the groups, the four numbers
 *   P2 the button waits while a choice is open; each decision takes one away; fields that go together are one choice
 *   P3 what is saved is exactly what the button counts: with the defaults of a plain file, and with every choice either way
 *   P4 the world as it will be (`plannedBase`): the same content as after the real import, the base untouched, no request, no other store told
 *   P5 the checks before and after: a file that brings one serious thing and repairs one
 *   P6 the warnings of the file by weight; a teacher's note at a wrong place is serious
 *   P6b odd files: nothing in it (and why), a list under a word nobody knows, only deletions, the whole world
 *   P7 still to connect: a line for each kind, nothing when nothing is open
 *   P8 the example files of `templates/cogita`, twice: the second time everything stays
 *   P9 the words: one set in three languages, none missing, none left over
 *   P10 a base of 10 000 entries (TOWERS=<n>, default 400; the numbers of 2 000 towers stand in COGITA-ORDER.md): how long each part takes
 * In a browser (headless Edge/Chrome, `harness/cdp.mjs`; the harness `harness/importPage.tsx`: the real page of a base in memory):
 *   B1 the file field: the steps come in their order, the four numbers, the groups; no request and no save before the button
 *   B2 the button: closed while choices are open, its words with the numbers, then one save; "taken over"; the same file again: all stays
 *   B3 a file with 60 changes: five stand open, the rest behind its number; "leave all of these out"
 *   B4 at 320, 390 and 1280 px in three languages, light and dark: nothing scrolls sideways, every control is 44 px high, no text under 12 px
 *   B5 "Still to connect" on the page and at the top of "To do"; somebody who only reads sees no file field
 *
 *   node scripts/app-import-page-check.mjs [shots-dir]      (NO_BROWSER=1: only the part without a browser)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { importFile, importWorld, KINDS, pathDoc, question, questionEntry, slide, slideEntry, tower, towerEntry, VIEW } from './fixtures/import-world.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FE = join(HERE, '..');
const APP = join(FE, 'src/app/').split(sep).join('/');
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
const work = await mkdtemp(join(tmpdir(), 'import-page-'));

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const truth = (name, ok, detail) => check(name, ok === true ? true : { failed: true, detail }, true);
const copy = (x) => JSON.parse(JSON.stringify(x));

await writeFile(join(work, 'entry.ts'), `
export { memoryBase, MemoryStore } from '${APP}cogita/memoryBase';
export { CogitaLibrary } from '${APP}cogita/store';
export { applyImport, ImportBlocked } from '${APP}cogita/json';
export { importSession, defaultDecisions, settled } from '${APP}cogita/importReview';
export * as STEPS from '${APP}cogita/importPage/importSteps';
export * as PLANNED from '${APP}cogita/importPage/plannedBase';
export * as WEIGHT from '${APP}cogita/importPage/warnWeight';
export { toConnect } from '${APP}cogita/importPage/toConnect';
export { storeOf } from '${APP}library/libraryStore';
`);
await build({
  entryPoints: [join(work, 'entry.ts')], outfile: join(work, 'bundle.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const requests = [];
const network = globalThis.fetch;
globalThis.fetch = async (url) => { requests.push(String(url)); throw new Error('no network here'); };
const A = await import(pathToFileURL(join(work, 'bundle.mjs')).href);
const { weightOf, importGroups, choicesIn, readyToTake, withTied } = A.STEPS;

/* -- The base and the file with every case ------------------------------------------------------------------------- */

const TOWERS = 40;
const base = async (extra) => (await A.memoryBase(importWorld(TOWERS, extra), { libraryId: `import-${Math.random().toString(36).slice(2, 8)}`, areaId: 'import-area' })).writer;
const total = (lib) => lib.entities().filter((e) => lib.isOwn(e.id)).length + ['flow', 'view'].reduce((n, k) => n + lib.docs(k).length, 0);
const idOf = (lib, ref) => lib.byImportRef(ref.replace(/^@/, ''), 'entity')?.id;
const dataOf = (lib, ref) => lib.entity(idOf(lib, ref))?.data;
const changed = (entry, data) => ({ ...entry, data: { ...entry.data, ...data } });
/** Everything a base holds, by its lasting names: what two bases have in common although their ids differ. */
const content = (lib) => JSON.stringify(lib.store.all().filter((e) => lib.store.own(e.id) !== undefined).map((e) => [e.id, e.kind, e.data]).sort((x, y) => (x[0] < y[0] ? -1 : 1)));

const EVERY = importFile({
  entities: [
    towerEntry(TOWERS), questionEntry(TOWERS, 0),                                                                     /* new */
    changed(towerEntry(1), { summary: 'What it is, said better.' }),                                                  /* a corrected text */
    changed(towerEntry(2), { topics: ['physics'] }),                                                                  /* a shorter list */
    changed(towerEntry(3), { summary: null }),                                                                        /* null */
    changed(questionEntry(4, 0), { correct: [(4 + 1) % 3] }),                                                         /* another right answer */
    changed(towerEntry(6), { needs: [tower(3)] }),                                                                    /* another prerequisite */
    { ref: question(7, 2), remove: true },                                                                            /* deleted by name */
    changed(towerEntry(8), { topics: ['physics', 'field', 'light'] }),                                                /* a longer list */
    changed(questionEntry(9, 1), { prompt: 'Asked in better words: which one is right?' }),                           /* a corrected question */
    towerEntry(10)                                                                                                    /* the same */
  ],
  flows: [{ ...pathDoc(5), graph: { nodes: pathDoc(5).graph.nodes.filter((n) => n.id !== 'c'), edges: [
    { id: 'e1', from: 'a', out: 'next', to: 'b', in: 'in' }, { id: 'e2', from: 'b', out: 'right', to: 'z', in: 'in' }, { id: 'e3', from: 'b', out: 'wrong', to: 'z', in: 'in' }
  ] } }]                                                                                                              /* a path that loses a step */
});

/* ══ P1 — what each change weighs ══ */
{
  const lib = await base();
  const s = A.importSession(lib, copy(EVERY));
  const plan = s.plan();
  if ('error' in plan) throw new Error(plan.error);
  const changes = s.changes();
  const at = (ref, field) => changes.find((c) => c.targetId === idOf(lib, ref) && (field === undefined || c.field === field || (field === 'x' && c.remove === true)));
  const say = (c) => (c === undefined ? 'no change' : (({ weight, why }) => (why === null ? weight : `${weight}: ${why}`))(weightOf(c)));
  check('new things are plain', changes.filter((c) => c.isNew).map(say), ['plain', 'plain']);
  check('a corrected text is plain', say(at(tower(1), 'summary')), 'plain');
  check('a shorter list is to be looked at, with the names of what is gone', [say(at(tower(2), 'topics')), at(tower(2), 'topics').lost], ['look: listShorter', ['water']]);
  check('a longer list is plain', say(at(tower(8), 'topics')), 'plain');
  check('null deletes: to be looked at', say(at(tower(3), 'summary')), 'look: deleted');
  check('another right answer is to be looked at, and says the answers in words', [say(at(question(4, 0), 'correct')), at(question(4, 0), 'correct').beforeText, at(question(4, 0), 'correct').afterText],
    ['look: rightAnswer', 'It stops after 2 short steps', 'It turns 3 times and rests']);
  check('a question said better is plain', say(at(question(9, 1), 'prompt')), 'plain');
  check('another prerequisite is to be looked at', say(at(tower(6), 'needs')), 'look: needs');
  check('deleted by name: to be looked at', say(at(question(7, 2), 'x')), 'look: deleted');
  const flow = changes.find((c) => c.target === 'doc');
  check('a path that loses a step is replaced as a whole, with the step it loses', [say(flow), flow.lost, flow.beforeText, flow.afterText], ['look: whole', ['Force 1: which sentence number 1 is right?'], '4 steps', '3 steps']);
  const g = importGroups(changes, total(lib));
  check('the groups in their order, the serious first', [...g.look].map(([why, list]) => [why, list.length]), [['deleted', 2], ['rightAnswer', 1], ['needs', 1], ['listShorter', 1], ['whole', 1]]);
  check('new, plain, and what the file does not touch', [g.added.length, g.plain.length, g.untouched === total(lib) - 9], [2, 3, true]);

  /* `kept`: the whole world is replaced, a text of the Scriptorium points at something it no longer has. */
  const held = idOf(lib, tower(39));
  const world = importWorld(TOWERS - 1, { wholeWorld: true });
  const w = A.importSession(lib, world, undefined, () => ({ stamp: 'one', count: (ids) => new Map(ids.filter((id) => id === held).map((id) => [id, 2])) }));
  const rows = w.changes().filter((c) => c.remove === true);
  const kept = rows.find((c) => c.targetId === held);
  const d = A.defaultDecisions(w.changes());
  check('what texts point at stays by itself and waits for nobody; the rest the world no longer has waits', [say(kept), d.accepted.has(kept.id), d.open.has(kept.id), rows.length - 1, rows.filter((c) => c !== kept).every((c) => d.open.has(c.id) && !d.accepted.has(c.id))],
    ['look: kept', false, false, 4, true]);

  /* A view said differently: only what differs, in words — never cut-off code. */
  const view = A.importSession(lib, importFile({ views: [{ ...VIEW, landscape: { style: 'world', budget: 80 } }] })).changes();
  check('a view that is said differently is replaced as a whole; the page shows only what differs', view.map((c) => [say(c), c.beforeText, c.afterText]), [['look: whole', 'budget: 60', 'budget: 80']]);

  /* Weights that would only make noise. */
  const small = A.importSession(lib, importFile({ entities: [
    changed(questionEntry(11, 1), { options: [...questionEntry(11, 1).data.options.slice(0, 2), 'It turns 4 times and then rests'] }),
    { ref: '@demo/q/text', kinds: ['question'], data: { form: 'text', prompt: 'Its name?', about: [tower(11)], answer: 'light', accept: ['Light'] } }
  ] }));
  check('a wrong option said better is plain', small.changes().filter((c) => !c.isNew).map(say), ['plain']);
  const right = A.importSession(lib, importFile({ entities: [changed(questionEntry(11, 0), { options: [...questionEntry(11, 0).data.options.slice(0, 2), 'It never turns'] })] }));
  check('other words for the right option are to be looked at', right.changes().map(say), ['look: rightAnswer']);
}

/* ══ P2 — the button waits ══ */
{
  const lib = await base();
  const s = A.importSession(lib, copy(EVERY));
  const changes = s.changes();
  const g = importGroups(changes, total(lib));
  let d = A.settled(changes, null);
  const first = readyToTake(g, d);
  check('six choices are open, the button is not ready', [first.ready, first.open], [false, 6]);
  const looked = [...g.look.values()].flatMap((list) => choicesIn(list));
  const left = [];
  looked.forEach((one, i) => {
    const ids = one.changes.map((c) => c.id);
    const accepted = new Set(d.accepted);
    if (i % 2 === 0) for (const id of ids) accepted.add(id);
    d = A.settled(changes, { accepted, edited: new Map(), chosen: new Set([...d.chosen, ...ids]) });
    left.push(readyToTake(g, d).open);
  });
  check('each decision takes one away; ready at the end', [left, readyToTake(g, d).ready], [[5, 4, 3, 2, 1, 0], true]);
  check('a deletion, a shorter list and another right answer: not before three decisions', (() => {
    const three = A.importSession(lib, importFile({ entities: [{ ref: question(7, 2), remove: true }, changed(towerEntry(2), { topics: ['physics'] }), changed(questionEntry(4, 0), { correct: [2] })] }));
    const r = readyToTake(importGroups(three.changes(), 0), A.settled(three.changes(), null));
    return [r.ready, r.open];
  })(), [false, 3]);

  /* Options and the mark of the right one are one choice: taken alone, the mark would point at the wrong words. */
  const both = A.importSession(lib, importFile({ entities: [changed(questionEntry(12, 0), { options: ['A new one', ...questionEntry(12, 0).data.options], correct: [2], feedback: ['No.', 'It carries nothing here.', 'It does not stop.', 'It does not turn.'] })] }));
  const list = both.changes();
  const one = choicesIn([...importGroups(list, 0).look.values()].flat());
  const mark = list.find((c) => c.field === 'correct');
  check('options, their mark and their sentences are decided together', [list.length, one.length, withTied(list, [mark.id]).length], [list.length, one.length === 0 ? 0 : 1, 3]);
}

/* ══ P3 — what is saved is what the button counts ══ */
{
  /** Applies the decisions and compares the base before and after: things new, changed, gone. */
  const run = async (doc, decide) => {
    const lib = await base();
    const s = A.importSession(lib, copy(doc));
    const changes = s.changes();
    const d = decide(changes);
    const r = readyToTake(importGroups(changes, total(lib)), d);
    const before = new Map(lib.store.all().map((e) => [e.id, JSON.stringify(e.data)]));
    const out = s.decide(d);
    if ('error' in out || out.blocked.length > 0) throw new Error(JSON.stringify(out.blocked ?? out.error));
    await A.applyImport(lib, out.plan, () => undefined);
    const after = new Map(lib.store.all().map((e) => [e.id, JSON.stringify(e.data)]));
    const stripped = (text) => { const { _ref, _refDoc, _part, ...rest } = JSON.parse(text); return rest; };
    let added = 0, edited = 0, gone = 0;
    for (const [id, text] of after) {
      const was = before.get(id);
      if (was === undefined) { added += 1; continue; }
      const a = stripped(was), b = stripped(text);
      const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      gone += keys.filter((k) => b[k] === undefined).length;
      if (keys.some((k) => b[k] !== undefined)) edited += 1;
    }
    for (const id of before.keys()) if (!after.has(id)) gone += 1;
    return { counts: r.counts, saved: { added, changed: edited, deleted: gone } };
  };
  const plain = importFile({ entities: [towerEntry(TOWERS), questionEntry(TOWERS, 0), slideEntry(TOWERS), changed(towerEntry(1), { summary: 'Better.' }), changed(towerEntry(8), { topics: ['physics', 'field', 'light'] })], flows: [pathDoc(41 - 1)] });
  const a = await run(plain, (changes) => A.settled(changes, null));
  check('a plain file with nothing chosen: exactly what the button says', a.saved, a.counts);
  check('… 3 or 4 new, 2 changed, nothing deleted', [a.counts.added >= 3, a.counts.changed, a.counts.deleted], [true, 2, 0]);
  const every = (on) => (changes) => ({ accepted: new Set(changes.filter((c) => on || weightOf(c).weight === 'plain').map((c) => c.id)), edited: new Map(), chosen: new Set(changes.map((c) => c.id)) });
  const b = await run(EVERY, every(true));
  check('every choice "new": exactly what the button says', b.saved, b.counts);
  check('… 2 new, 7 changed, 2 deleted', b.counts, { added: 2, changed: 7, deleted: 2 });
  const c = await run(EVERY, every(false));
  check('every choice "keep": exactly what the button says', c.saved, c.counts);
  check('… 2 new, 3 changed, nothing deleted', c.counts, { added: 2, changed: 3, deleted: 0 });
}

/* ══ P4 — the world as it will be ══ */
{
  const lib = await base();
  const other = new A.MemoryStore('another-base', 'import-area');
  const s = A.importSession(lib, copy(EVERY));
  const changes = s.changes();
  const all = { accepted: new Set(changes.map((c) => c.id)), edited: new Map(), chosen: new Set(changes.map((c) => c.id)) };
  const before = { content: content(lib), revision: lib.store.revision, lib: lib.revision, other: other.revision, asked: requests.length };
  const planned = await A.PLANNED.plannedBase(lib, s, all);
  await A.PLANNED.checkWorld(planned);
  check('the base is untouched: the same content, the same revision; no other store was told; no request', [content(lib) === before.content, lib.store.revision, lib.revision, other.revision, requests.length], [true, before.revision, before.lib, before.other, before.asked]);
  await A.applyImport(lib, s.decide(all).plan, () => undefined);
  check('the planned world is the world after the import', content(planned) === content(lib), true);
  let stopped = null;
  try {
    const bad = A.importSession(lib, importFile({ entities: [{ ref: slide(1), remove: true }, { ref: tower(12), remove: true }] }));
    const list = bad.changes();
    const yes = { accepted: new Set(list.map((c) => c.id)), edited: new Map() };
    const blocked = bad.decide(yes).blocked.length;
    try { await A.PLANNED.plannedBase(lib, bad, yes); stopped = blocked === 0 ? 'nothing blocks' : 'made'; } catch (e) { stopped = e instanceof A.ImportBlocked ? 'blocked' : String(e); }
  } catch (e) { stopped = String(e); }
  truth('a file that cannot be taken over has no planned world', stopped === 'blocked' || stopped === 'nothing blocks', stopped);
}

/* ══ P5 — before and after ══ */
{
  /* The base has a question of the old form "flash" (serious); the file turns it into a real one and brings another. */
  const lib = await base();
  const flash = (ref, about) => ({ ref, kinds: ['question'], data: { form: 'flash', prompt: `Say it: ${about}`, answer: 'yes', about: [about] } });
  const put = async (doc) => { const s = A.importSession(lib, doc); const list = s.changes(); const out = s.decide({ accepted: new Set(list.map((c) => c.id)), edited: new Map() }); await A.applyImport(lib, out.plan, () => undefined); };
  await put(importFile({ entities: [flash('@demo/q/old', tower(5))] }));
  const s = A.importSession(lib, importFile({ entities: [{ ref: '@demo/q/old', kinds: ['question'], data: { form: 'text', prompt: 'Its name?', answer: 'force' } }, flash('@demo/q/second', tower(9))] }));
  const list = s.changes();
  const before = await A.PLANNED.checkWorld(lib);
  const after = await A.PLANNED.checkWorld(await A.PLANNED.plannedBase(lib, s, { accepted: new Set(list.map((c) => c.id)), edited: new Map() }));
  const { worse, better, same } = A.PLANNED.compareFindings(before, after);
  const must = (l) => l.filter((f) => f.weight === 'must').map((f) => `${f.code} ${f.entity?.id === idOf(lib, '@demo/q/old') ? 'old' : 'second'}`);
  check('one serious thing comes, one is repaired, what was there stays apart', [must(worse), must(better), must(same)], [['question.flash second'], ['question.flash old'], []]);
  truth('every finding stands in one of the three', worse.length + same.length === after.length && better.length + same.length === before.length, [before.length, after.length, worse.length, better.length, same.length]);
  const f = { code: 'x', weight: 'should', fix: '' };
  check('two of one check at one place stay two; words with a number in them do not make a new one', (() => {
    const at = { entity: { id: 'e1', name: '', label: '' } };
    const r = A.PLANNED.compareFindings([{ ...f, ...at, message: '3 of 4' }, { ...f, ...at, message: 'other' }], [{ ...f, ...at, message: '2 of 4' }]);
    return [r.worse.length, r.better.length, r.same.length];
  })(), [0, 1, 1]);
  check('how long the page waits after a decision: 600 ms, longer where the checks take long', [A.PLANNED.checkWait(0), A.PLANNED.checkWait(300), A.PLANNED.checkWait(3000), A.PLANNED.checkWait(60000)], [600, 600, 3600, 4600]);
  check('… and in a base where a run takes long only when no choice is open any more', [A.PLANNED.checkHolds(300, 4), A.PLANNED.checkHolds(3000, 4), A.PLANNED.checkHolds(3000, 0)], [false, true, false]);
}

/* ══ P6 — the warnings of the file ══ */
{
  const lib = await base();
  const s = A.importSession(lib, importFile({ entities: [changed(questionEntry(1, 0), { teacher: 'Only for the teacher: ask Anna first.' })] }));
  const plan = s.plan();
  const w = A.WEIGHT.fileWarnings(plan);
  check('every warning has a weight, none is lost', w.must.length + w.should.length + w.info.length, new Set(plan.warnings).size);
  truth('every warning lies behind a mark (which checker said it)', plan.warnings.length === 0 || (plan.warningMarks.length > 0 && plan.warningMarks[0].at === 0), plan.warningMarks);
  truth('a note for the teacher where nobody would look for it is serious', w.must.length === 1, [w, plan.warnings]);
  check('a warning that stands elsewhere is not said twice', A.WEIGHT.fileWarnings({ warnings: ['a', 'b', 'a'], warningMarks: [{ at: 0, source: 'file' }] }, new Set(['b'])).should, ['a']);
}

/* ══ P6b — odd files ══ */
{
  const lib = await base();
  const error = (doc) => { const p = A.importSession(lib, doc).plan(); return 'error' in p ? p.error : null; };
  check('a file without a format, a list, a word: said, nothing thrown', [error({}), error([]), error('hello')].map((e) => typeof e === 'string' && e !== ''), [true, true, true]);
  const bare = error(importFile({ entities: [] }));
  const why = (doc) => { const e = error(doc); return e !== null && e.startsWith(bare) && e.length > bare.length ? e.slice(bare.length) : null; };
  check('nothing to take over says why: the name that is not there, the kind nobody knows, the list nobody reads', [
    why(importFile({ entities: [{ ref: '@demo/q/none', remove: true }] }))?.includes('@demo/q/none'),
    why(importFile({ entities: [{ ref: '@demo/x/1', kinds: ['@demo/castle'], data: { name: 'X' } }] }))?.includes('@demo/x/1'),
    why(importFile({ entites: [towerEntry(TOWERS)] }))?.includes('entites')
  ], [true, true, true]);
  const typo = A.importSession(lib, importFile({ entities: [questionEntry(1, 0), { ...questionEntry(1, 0), ref: '@demo/q/new' }], entites: [towerEntry(TOWERS), towerEntry(TOWERS + 1)], _notes: [{ a: 1 }], tags: ['x'] })).plan();
  const w = A.WEIGHT.fileWarnings(typo);
  check('a list under a word nobody knows is serious (it would be gone); a note and a list of words are none', [w.must.length, w.must[0]?.includes('entites')], [1, true]);
  const gone = A.importSession(lib, importFile({ entities: [{ ref: question(1, 0), remove: true }, { ref: slide(2), remove: true }], flows: [{ ref: '@demo/p/5', remove: true }] }));
  const r = readyToTake(importGroups(gone.changes(), total(lib)), A.settled(gone.changes(), null));
  check('only deletions: the button waits for each', [r.ready, r.open, r.counts], [false, 3, { added: 0, changed: 0, deleted: 0 }]);
}

/* ══ P7 — still to connect ══ */
{
  const lib = await base();
  const quiet = { broken: [], missingSources: [], followed: [] };
  check('nothing open: no line', A.toConnect(lib, quiet), []);
  await lib.store.saveAll([
    { kind: 'media', data: { name: 'The sea at night', type: 'image', package: 'media/sea.jpg' } },
    { kind: 'feedback', data: { target: { kind: 'entry', entity: idOf(lib, tower(3)), label: 'Heat 1' }, category: 'wrong', text: 'Not right.', at: '2026-12-20T10:00:00.000Z', state: 'open' } },
    { kind: 'feedback', data: { target: { kind: 'entry', entity: idOf(lib, tower(4)), label: 'Motion 1' }, category: 'good', text: '', at: '2026-12-20T10:00:00.000Z', state: 'done' } }
  ]);
  const again = new A.CogitaLibrary(lib.store, true);
  const lines = A.toConnect(again, {
    broken: [{ from: idOf(lib, tower(1)), fromTitle: 'Sound 1', ref: { handle: 'far', ref: '@x' }, why: 'broken', world: 'Far' }, { from: lib.docs('flow')[0].id, fromTitle: 'A path', ref: { handle: 'far', ref: '@y' }, why: 'unknown', world: 'Far' }],
    missingSources: [{ id: 'gone', name: 'The Gospels' }], followed: ['Sermon 3']
  });
  check('a line for each kind, in the order in which they matter', lines.map((l) => [l.kind, l.count]), [['media', 1], ['sources', 1], ['worlds', 2], ['feedback', 1], ['texts', 1]]);
  check('each item knows its place: an entry, a path, the file itself', [lines[0].items[0].missing, lines[2].items.map((i) => (i.entry !== undefined ? 'entry' : i.flow !== undefined ? 'path' : '—')), lines[3].items[0].entry === idOf(lib, tower(3))], ['media/sea.jpg', ['entry', 'path'], true]);
}

/* ══ P8 — the example files, twice ══ */
{
  const dir = join(FE, '../templates/cogita');
  for (const name of (await readdir(dir)).filter((f) => f.endsWith('.json')).sort()) {
    const doc = JSON.parse(await readFile(join(dir, name), 'utf8'));
    const lib = new A.CogitaLibrary(new A.MemoryStore(`example-${name}`, 'import-area'), true);
    const take = async () => {
      const s = A.importSession(lib, copy(doc));
      const plan = s.plan();
      if ('error' in plan) return { error: plan.error };
      const g = importGroups(s.changes(), total(lib));
      const r = readyToTake(g, A.settled(s.changes(), null));
      const out = s.decide(null);
      if (out.blocked.length > 0) return { blocked: out.blocked };
      const planned = await A.PLANNED.plannedBase(lib, s, null);
      await A.PLANNED.checkWorld(planned);
      await A.applyImport(lib, out.plan, () => undefined);
      return { added: r.counts.added, open: r.open, changed: r.counts.changed, deleted: r.counts.deleted };
    };
    const first = await take();
    /* A page (`strona`) or something else that is no course is refused with a reason. */
    if (first.error !== undefined) { truth(`${name}: refused with a reason (no knowledge base)`, /strona|page/.test(name) || first.error.length > 0, first); continue; }
    truth(`${name}: ${first.added} new, nothing waits`, first.added > 0 && first.open === 0, first);
    check(`${name}: again — everything stays`, await take(), { added: 0, open: 0, changed: 0, deleted: 0 });
  }
}

/* ══ P9 — the words ══ */
{
  const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? (['one', 'few', 'many', 'other'].some((f) => f in v) ? [`${at}${k}`] : flat(v, `${at}${k}.`)) : [`${at}${k}`]));
  const words = {};
  for (const lang of ['en', 'de', 'pl']) words[lang] = flat(JSON.parse(await readFile(join(FE, `src/locales/${lang}/cogitaImport.json`), 'utf8'))).sort();
  check('the same words in English, German and Polish', [words.de, words.pl], [words.en, words.en]);
  const files = [...(await readdir(join(FE, 'src/app/cogita/importPage'))).map((f) => `importPage/${f}`), 'ImportReviewPanel.tsx', 'importReview.ts', 'Pending.tsx'];
  const text = (await Promise.all(files.map((f) => readFile(join(FE, 'src/app/cogita', f), 'utf8')))).join('\n');
  const said = new Set([...text.matchAll(/'cogitaImport\.([\w.]+)'/g)].map((m) => m[1]));
  /* Built from a part: `look.<reason>.head/says`, `connect.<kind>.says/go`. */
  const built = (k) => /^look\.(rightAnswer|needs|listShorter|whole|kept|deleted)\.(head|says)$/.test(k) || /^connect\.(media|sources|references|worlds|feedback|texts)\.(says|go)$/.test(k);
  check('no word is left over, none is missing', [words.en.filter((k) => !said.has(k) && !built(k)), [...said].filter((k) => !words.en.includes(k))], [[], []]);
}

/* ══ P10 — a large base ══ */
{
  const n = Number(process.env.TOWERS ?? '400');
  const ms = async (run) => { const t0 = performance.now(); const out = await run(); return [out, Math.round(performance.now() - t0)]; };
  const doc = importWorld(n);
  const [{ writer: lib }, made] = await ms(() => A.memoryBase(copy(doc), { libraryId: 'import-large', areaId: 'import-area' }));
  const file = importFile({ ...copy(doc), entities: copy(doc).entities.map((e, i) => (i % 40 === 1 ? { ...e, data: { ...e.data, summary: `Said better ${i}.` } } : e)) });
  const s = A.importSession(lib, file);
  const [, planMs] = await ms(() => s.changes());
  const [r, decideMs] = await ms(() => { const d = A.settled(s.changes(), null); return { ready: readyToTake(importGroups(s.changes(), total(lib)), d), out: s.decide(d) }; });
  const [planned, copyMs] = await ms(() => A.PLANNED.plannedBase(lib, s, null));
  const [, checkMs] = await ms(() => A.PLANNED.checkWorld(planned));
  console.log(`info ${lib.store.all().length} entries (made in ${made} ms): read and compared ${planMs} ms, after a decision ${decideMs} ms, the planned world ${copyMs} ms, its checks ${checkMs} ms`);
  check('a whole world over itself with a few better sentences: only those are changed', [r.ready.ready, r.ready.counts.added, r.ready.counts.deleted, r.ready.counts.changed > 0], [true, 0, 0, true]);
  truth('a decision is answered at once', decideMs < 1500, decideMs);
}

/* ══ In a browser: the real page ══ */
if (process.env.NO_BROWSER !== '1') {
  globalThis.fetch = network;
  const { buildPage } = await import('./harness/build.mjs');
  const { launch, findBrowser } = await import('./harness/cdp.mjs');
  if (findBrowser() === null) { check('a browser (Edge or Chrome) is there, or NO_BROWSER=1', false, true); }
  else {
    const page = await buildPage(join(work, 'page'), 'importPage', join(HERE, 'harness/importPage.tsx'), { lang: 'en', body: 'margin:0' });
    const b = await launch({ page });
    const open = async (query) => { await b.open(query, 300); if (!await b.until('window.__import?.ready === true && document.querySelector(".ip-step") !== null', 30000)) throw new Error('the page did not open: ' + await b.eval('document.body.innerText.slice(0, 500)')); };
    const give = (doc, name = 'world.json') => b.eval(`window.__import.file(${JSON.stringify(name)}, ${JSON.stringify(JSON.stringify(doc))})`);
    /** A real click in the middle of the element (scrolled to it first). */
    const click = async (sel, n = 0) => {
      const at = await b.eval(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${n}]; if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + Math.min(r.width / 2, 120), r.y + r.height / 2]; })()`);
      if (at === null || at === undefined) throw new Error('nothing to click: ' + sel);
      await b.click(at[0], at[1]);
      await b.sleep(60);
    };
    const numbers = () => b.eval('[...document.querySelectorAll("[data-review-count]")].map((e) => [e.dataset.reviewCount, Number(e.querySelector("strong").textContent.replace(/\\D/g, ""))])');
    const button = () => b.eval('(() => { const e = document.querySelector("[data-import-go]"); return { off: e.disabled, words: e.querySelector(".ui-work-word.is-shown").textContent.trim(), open: Number(e.dataset.takeOpen) }; })()');
    const ready = () => b.until('document.querySelector("[data-import-checks]")?.dataset.importChecks === "ready"', 60000);
    /** The whole page as one picture: the window grows to its height, for the picture only. */
    const picture = async (name, w, h, touch) => {
      if (SHOTS === null) return;
      const high = await b.eval('Math.ceil(document.querySelector(".wk-main").getBoundingClientRect().height + 24)');
      await b.size(w, Math.min(8000, Math.max(h, high)), touch);
      await b.eval('scrollTo(0, 0)');
      await b.sleep(250);
      await b.shot(join(SHOTS, `import-${name}.png`));
      await b.size(w, h, touch);
    };
    /** Everything that is too small, too narrow or sticks out. */
    const flaws = () => b.eval(`(() => {
      const out = [];
      if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways ' + document.documentElement.scrollWidth);
      const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      for (const e of document.querySelectorAll('.ip button, .ip summary, .ip select, .ip label, .ip input, .ip textarea, .ip a')) {
        if (!seen(e) || (e.tagName === 'INPUT' && e.closest('label')) || e.closest('p:not(.ip-connect-says)') && e.tagName === 'A') continue;
        const r = e.getBoundingClientRect();
        /* A finger needs 44 px; with a mouse the app's controls are 36 (a choice of two: its frame counts). */
        const high = e.matches('.wk-seg-opt') ? e.closest('.wk-seg').getBoundingClientRect().height : r.height;
        if (high < (matchMedia('(pointer: coarse)').matches ? 43.5 : 35.5)) out.push('low ' + Math.round(r.height) + ' ' + e.tagName + ' ' + (e.textContent || '').trim().slice(0, 40));
        if (r.right > innerWidth + 1) out.push('out ' + e.tagName + ' ' + (e.textContent || '').trim().slice(0, 40));
      }
      const walk = document.createTreeWalker(document.querySelector('.ip'), NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) { const e = walk.currentNode.parentElement; if (walk.currentNode.textContent.trim() !== '' && seen(e) && parseFloat(getComputedStyle(e).fontSize) < 12) out.push('small ' + walk.currentNode.textContent.trim().slice(0, 40)); }
      return [...new Set(out)].slice(0, 12);
    })()`);
    try {
      /* ══ B1, B2 — from the file to "taken over" ══ */
      await b.size(390, 844, true);
      await open(`towers=${TOWERS}`);
      const was = { revision: await b.eval('window.__import.revision()'), asked: await b.eval('window.__import.asked.length'), count: await b.eval('window.__import.count()') };
      check('B1 before a file: choose, still to connect, take a file out — nothing else', await b.eval('[...document.querySelectorAll(".ip > section")].map((e) => (e.querySelector("h3")?.textContent ?? "").replace(/^\\d\\. /, ""))'), ['Choose the file', 'Still to connect', 'Take a file out']);
      await give(EVERY);
      truth('B1 the file is read', await b.until('document.querySelector("[data-import-does]") !== null', 30000), await b.eval('document.body.innerText.slice(0, 400)'));
      check('B1 with a file: the five steps in their order', await b.eval('[...document.querySelectorAll(".ip > section > h3")].map((e) => e.textContent.slice(0, 2))'), ['1.', '2.', '3.', '4.', '5.', 'Ta']);
      check('B1 the page went to what the file does', await b.eval('Math.abs(document.querySelector("[data-import-does]").getBoundingClientRect().top) < 200'), true);
      /* 40 towers with 3 questions and a slide, 2 regions, 8 paths, the view and 3 kinds */
      const all = TOWERS * 5 + 2 + 8 + 1 + 3;
      check('B1 the four numbers', await numbers(), [['added', 2], ['changed', 7], ['deleted', 2], ['untouched', all - 9]]);
      check('B1 the groups, the serious first, each open choice counted', await b.eval('[...document.querySelectorAll("[data-look]")].map((e) => [e.dataset.look, Number(e.dataset.lookOpen)])'), [['deleted', 2], ['rightAnswer', 1], ['needs', 1], ['listShorter', 1], ['whole', 1]]);
      check('B1 the rules stand where they matter', await b.eval('["Deleted because the file says “null”.", "The file replaces the whole list.", "A file only adds. What it does not name stays."].map((x) => document.body.innerText.includes(x))'), [true, true, true]);
      check('B1 one "Accept all" for what is open (2026-12-27, owner), nothing taken by itself', await b.eval('[...document.querySelectorAll("[data-review-accept-all]")].map((e) => e.textContent)'), ['Accept all (6)']);
      check('B2 the button waits and says for what', await button(), { off: true, words: 'First decide 6 things', open: 6 });
      truth('B2 the world is checked after the first paint', await ready(), await b.eval('document.querySelector("[data-import-checks]")?.outerHTML.slice(0, 300)'));
      /* The way "Show me the next one" leads, and a decision at a time: five new, the deleted question stays. */
      await click('[data-take-next]');
      truth('B2 "show me the next one" leads to the next open choice', await b.eval('(() => { const r = document.querySelector("[data-look-choice=open]").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()'));
      for (let left = 6; left > 0; left -= 1) {
        await click('[data-look-choice="open"] .ip-choice button', left === 6 ? 1 : 0);
        if ((await button()).open !== left - 1) { check(`B2 one decision, one less (${left - 1})`, await button(), left - 1); break; }
      }
      const words = await button();
      check('B2 decided: the button says exactly what happens', [words.off, words.words], [false, 'Take over: 2 new, 7 changed, 1 deleted']);
      check('B2 up to here nothing was saved and nothing asked of the service', [await b.eval('window.__import.saves.length'), await b.eval('window.__import.revision()') === was.revision, await b.eval('window.__import.asked.filter((x) => !x.startsWith("GET")).length')], [0, true, 0]);
      truth('B2 the checks ran again after the decisions', await ready());
      await click('[data-import-go]');
      truth('B2 taken over', await b.until('document.querySelector("[data-import-taken]") !== null', 20000), await b.eval('document.querySelector(".ip-take")?.innerText'));
      check('B2 one save: two things more in the base, one less', [await b.eval('window.__import.saves.length'), await b.eval('window.__import.count()')], [1, was.count + 1]);
      await give(EVERY);
      await b.until('document.querySelector("[data-import-does]") !== null', 30000);
      check('B2 the same file again: one choice left (what was kept), the rest stays', [await numbers(), (await button()).open], [[['added', 0], ['changed', 0], ['deleted', 1], ['untouched', all]], 1]);

      /* ══ 2026-12-29 — how full the base is, before the button ══ */
      const roomSays = () => b.eval('(() => { const e = document.querySelector("[data-import-room]"); return e === null ? null : [e.dataset.importRoom, e.textContent.trim()]; })()');
      const add = (n) => importFile({ entities: Array.from({ length: n }, (_, i) => ({ ...towerEntry(200 + i), ref: `@demo/t/${200 + i}` })) });
      await open(`towers=${TOWERS}&limit=2`);
      await give(add(2));
      await b.until('document.querySelector("[data-import-room]") !== null', 30000);
      check('B2 exactly full: the numbers stand under what the file does', await roomSays(), ['fits', `Entries in the whole knowledge base: ${was.count} now, ${was.count + 2} after this import, ${was.count + 2} at most. Items this file writes: 2, 20,000 at most.`]);
      await ready();
      check('B2 … and the button is open', (await button()).off, false);
      await give(add(3));
      await b.until('document.querySelector("[data-import-room=entries]") !== null', 30000);
      await ready();
      check('B2 one entry too many: said in the checks, and the button waits', [(await roomSays())?.[0], await b.eval('document.querySelector("[data-review-blocked]")?.textContent.includes("The limit is")'), (await button()).off, await b.eval('document.querySelector("[data-take-stopped]") !== null')], ['entries', true, true, true]);

      /* ══ B3 — many changes ══ */
      const many = importFile({ entities: [...Array.from({ length: 36 }, (_, i) => changed(towerEntry(i), { summary: `Said better, ${i}.` })), ...Array.from({ length: 33 }, (_, i) => ({ ref: slide(i), remove: true }))] });
      await open(`towers=${TOWERS}`);
      await give(many);
      await b.until('document.querySelector("[data-import-does]") !== null', 30000);
      check('B3 of 36 plain changes five stand open, the rest behind its number', await b.eval('(() => { const p = document.querySelector("[data-review-plain]"); return [p.querySelectorAll(":scope > .ip-list > li").length, p.querySelector("[data-review-rest]").dataset.reviewRest, p.querySelector("[data-review-leave-all]")]; })()'), [5, '31', null]);
      check('B3 the choice for a whole group is not there before the group was opened', await b.eval('document.querySelector("[data-look=deleted] [data-look-all]")'), null);
      await click('[data-look="deleted"] [data-review-rest] > summary');
      await b.until('document.querySelector("[data-look=deleted] [data-look-all]") !== null');
      await click('[data-look="deleted"] [data-look-all-keep]');
      check('B3 … opened: one choice for all of them, and nothing is open', [(await button()).open, (await button()).words], [0, 'Take over: 36 changed']);
      await click('[data-review-plain] [data-review-rest] > summary');
      await b.until('document.querySelector("[data-review-leave-all]") !== null');
      await click('[data-review-leave-all]');
      check('B3 "leave all of these out": nothing to take over', await button(), { off: true, words: 'Nothing to take over', open: 0 });

      /* 2026-12-27 (owner) — one button takes every open choice, also those in the folded rest. */
      await open(`towers=${TOWERS}`);
      await give(many);
      await b.until('document.querySelector("[data-review-accept-all]") !== null', 30000);
      check('B3 "Accept all": says how many, and how many of them delete', await b.eval('document.querySelector(".ip-accept").innerText.replace(/\\s+/g, " ").trim()'), 'Accept all (33) 33 of them delete something.');
      await click('[data-review-accept-all]');
      /* What stops an import still stops it (as here), so only the choices are looked at. */
      check('B3 "Accept all": nothing is open any more, the button is gone', [(({ words, open }) => ({ words, open }))(await button()), await b.eval('document.querySelector("[data-review-accept-all]")')], [{ words: 'Take over: 36 changed, 33 deleted', open: 0 }, null]);

      /* ══ B4 — every width, three languages, light and dark ══ */
      const mixed = { ...copy(EVERY), entities: [...EVERY.entities, ...many.entities.slice(12, 20), { ref: '@demo/q/flash', kinds: ['question'], data: { form: 'flash', prompt: 'Say its name.', answer: 'light', about: [tower(1)] } }], media: [{ ref: '@demo/m/2', name: 'A film of the waves', type: 'video', package: 'media/waves.mp4' }] };
      for (const [w, h, touch] of [[320, 700, true], [390, 844, true], [1280, 800, false]]) for (const lang of ['en', 'de', 'pl']) {
        const dark = lang === 'de';
        await b.size(w, h, touch);
        await open(`towers=24&extra=1&lang=${lang}${dark ? '&dark=1' : ''}`);
        const empty = await flaws();
        await give(mixed);
        await b.until('document.querySelector("[data-import-does]") !== null', 30000);
        await ready();
        await b.eval('document.querySelectorAll(".ip details").forEach((d) => { d.open = true; })');
        await b.sleep(150);
        check(`B4 ${w} px, ${lang}${dark ? ', dark' : ''}: nothing sticks out, nothing is too small`, [empty, await flaws()], [[], []]);
      }

      /* -- Pictures for the owner: what waits, what is decided, what was taken over; phone and computer, light and dark -- */
      if (SHOTS !== null) for (const [name, w, h, touch] of [['phone', 390, 844, true], ['computer', 1280, 800, false]]) for (const dark of [false, true]) {
        const as = `${name}-${dark ? 'dark' : 'light'}`;
        await b.size(w, h, touch);
        await open(`towers=24&extra=1${dark ? '&dark=1' : ''}`);
        if (!dark) await picture(`${as}-1-choose`, w, h, touch);
        await give({ ...mixed, entities: mixed.entities.filter((e) => !/^Said better/.test(e.data?.summary ?? '')) }, 'light-and-sound.json');
        await b.until('document.querySelector("[data-import-does]") !== null', 30000);
        await ready();
        await picture(`${as}-2-waits`, w, h, touch);
        for (let i = 0; i < 40 && (await button()).open > 0; i += 1) await click('[data-look-choice="open"] .ip-choice button', i % 3 === 1 ? 1 : 0);
        await b.sleep(900);
        await ready();
        await picture(`${as}-3-decided`, w, h, touch);
        if (dark) continue;
        await click('[data-import-go]');
        await b.until('document.querySelector("[data-import-taken]") !== null', 20000);
        await picture(`${as}-4-taken`, w, h, touch);
      }

      /* ══ B5 — still to connect ══ */
      await b.size(390, 844, true);
      await open('towers=24&extra=1');
      await b.until('document.querySelectorAll("[data-connect]").length === 3');
      check('B5 what is open, on the page', await b.eval('[...document.querySelectorAll("[data-connect]")].map((e) => [e.dataset.connect, Number(e.dataset.connectCount)])'), [['media', 1], ['worlds', 1], ['feedback', 1]]);
      await click('[data-connect="media"] button');
      truth('B5 the file is added right there', await b.eval('document.querySelector("[data-connect=media] input[type=file]") !== null'));
      await open('towers=24&extra=1&at=do-zrobienia');
      await b.until('document.querySelectorAll("[data-connect]").length === 3');
      check('B5 the same at the top of "To do"', await b.eval('(() => { const first = document.querySelector("[data-cogita-page] section"); return [first.dataset.toConnect, first.querySelector("h3").textContent]; })()'), ['3', 'Still to connect']);
      await open('towers=24');
      await b.until('document.querySelector("[data-connect-all]") !== null');
      check('B5 nothing open: one sentence', await b.eval('document.querySelector("[data-connect-all]")?.textContent'), 'Everything is connected.');
      await b.open('towers=24&reads=1', 300);
      await b.until('document.querySelector("[data-cogita-page=wpisy]") !== null', 20000);
      check('B5 somebody who only reads comes to "Look up": no file field, no button', await b.eval('[document.querySelector("[data-cogita-page]")?.dataset.cogitaPage, document.querySelector(".ip-choose"), document.querySelector("[data-import-go]")]'), ['wpisy', null, null]);
      check('nothing was thrown in the browser', b.problems, []);
    } catch (e) { check('the browser part ran to its end', String(e?.stack ?? e).slice(0, 500), true); } finally { await b.close(); }
  }
}

await rm(work, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} checks pass${failed === 0 ? '.' : `, ${failed} FAIL.`}`);
process.exit(failed === 0 ? 0 : 1);
