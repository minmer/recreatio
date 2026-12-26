/**
 * 2026-12-26 — CUTTING A WORLD AND JOINING TWO (documentation/COGITA-WORLDS.md, 4d; `cogita/worlds/cut/`), without a browser and without a
 * service, on made-up worlds (`lib/madeUpWorld.mjs`) with everything in them that a cut could tear:
 *   1. 24 towers, five learners: tower by tower, place by place, value by value the same before, after the cut, and after joining again;
 *   2. every rule by itself: ids and lasting names, templates, unknown kinds, "down" and dependencies, questions of both sides, shared
 *      slides, tags, looks, class views, feedback, files, the settings of the three bases;
 *   3. answers given after the cut: they count where they counted, also after joining — and mistakes made on both sides of one question do
 *      not add up; what was answered between a cut, a join and another cut counts in both worlds of today;
 *   4. what refuses before anything happens; the same ids when a plan is made anew; a version that no longer fits; what was written between
 *      the last look and the commit goes where its tower is, for a cut and for a join;
 *   5. a cut of a cut, with a third world that names things of the first;
 *   6. joining: equal names for different things, a copy that was changed;
 *   7. 600 towers, 6 000 questions, 8 regions, 20 stories, 10 laboratories, 5 learners;
 *   8. dice: other worlds, other learners, other choices (`seeds`);
 *   9. afterwards: what a learner deletes or changes, old addresses, what can be chosen, which base may not be deleted.
 * Carrying it out (`run.ts`) is checked against a real service; its page in `app-worlds-cut-page-check.mjs`.
 *
 *   node scripts/app-worlds-cut-check.mjs                all of it (in 8 three worlds)
 *   node scripts/app-worlds-cut-check.mjs small          without 7
 *   node scripts/app-worlds-cut-check.mjs seeds 1-40     only 8, with these; what differs is shown card by card
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { LARGE, madeUpWorld, random } from './lib/madeUpWorld.mjs';
import { idNo, worldToCut } from './lib/worldToCut.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-worlds-cut-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await build({
  stdin: { resolveDir: app, sourcefile: 'entry.ts', loader: 'ts', contents: `
    export * from './cogita/worlds/cut/plan';
    export * from './cogita/worlds/cut/tryCut';
    export * from './cogita/worlds/cut/preview';
    export * from './cogita/worlds/cut/from';
    export * from './cogita/worlds/cut/refs';
    export * from './cogita/worlds/cut/choose';
    export * from './cogita/worlds/cut/records';
    export { lateOf } from './cogita/worlds/cut/late';
    export { leadOn, ledTrail, movedFrom, emptied, neededBy, stands, standsNow } from './cogita/worlds/leadOn';
    export { along, fromSign } from './cogita/worlds/cut/along';
    export { backHere, originOf } from './cogita/worlds/cut/fromLearner';
    export { readWithOld } from './cogita/worlds/proofs';
    export { memoryBase, MemoryStore } from './cogita/memoryBase';
    export { CogitaLibrary, readSettings } from './cogita/store';
    export { setClassView } from './cogita/classes/subWorld';
    export { EMPTY_PROGRESS } from './cogita/learn';
    export { exportCourse, importProblems, planImport } from './cogita/json';
    export { homeImportProblems } from './cogita/worlds/homeChecks';
    export { readNear } from './cogita/worlds/near';
    export { heightMapOf } from './cogita/worlds/heightMap';
    export { knownessIn } from './cogita/worldmap/model/evidence';
  ` },
  bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const HOUR = 3_600_000, DAY = 24 * HOUR;
const NOW = Date.parse('2026-12-26T12:00:00.000Z');
const CUT_AT = '2026-12-26T11:59:00.000Z';
const AREA = '00000000-0000-7000-8000-00000000a000';
const HERE = idNo(1);

const CLASS = idNo(888);
const { rich, baseOf, furnish, reading, progress, learners } = worldToCut(m, { NOW, AREA, CLASS });
const COMMON = new Set(['kind', 'template', 'look', 'reward', 'graphic', 'kit']);
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : typeof v === 'object' && v !== null ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
const wrong = (trial) => trial.differences.flatMap((d, i) => d.slice(0, 6).map((x) => `learner ${i}: ${JSON.stringify(x)}`)).join('\n');

async function explain(before, after, held, trial) {
  after = [...after];
  const name = (id) => { for (const l of [...before, ...after]) { const e = l.entry(id); if (e) return e.data._ref ?? id; } return id; };
  for (const [i, ds] of trial.differences.entries()) {
    if (ds.length === 0) continue;
    const b = await m.standingOf(before, held[i], NOW), a = await m.standingOf(after, held[i], NOW);
    for (const d of ds.filter((x) => ['known', 'won', 'level', 'falls'].includes(x.what)).slice(0, 1)) {
      console.log('--', i, d.what, name(d.of), d.before, d.after);
      for (const [when, list] of [['before', b], ['after', a]]) for (const s of list) {
        if (!s.lib.isOwn(d.of)) continue;
        for (const g of s.model.towers.get(d.of).groups) {
          const st = s.state.groups.get(g);
          const own = [...s.progress.answers.values()].filter((x) => s.model.cardGroup.get(x.key) === g || s.model.questionGroups.get(x.question)?.includes(g));
          console.log('  ', when, s.lib.libraryId.slice(-3), g.split(/[:#]/).map(name).join(':'), JSON.stringify(st?.trail.slice(-3).map((h) => [h.at, h.real === null ? null : h.real.interval, h.extra])), own.slice(-3).map((x) => `${name(x.question)}@${new Date(x.at).toISOString().slice(5, 16)}=${x.correctness}${x.via ? ' via ' + name(x.via) : ''}`).join(' | '), 'at the same time', [...s.progress.answers.values()].filter((x) => x.at === st?.lastAt || x.at === st?.held?.at).map((x) => `${name(x.question)} ${x.key.length} ${x.via ? name(x.via) : ''}`).join(','), 'covered by', [...s.model.covers].filter(([, l]) => l.includes(g)).map(([x]) => x.split(/[:#]/).map(name).join(':')).join(','));
        }
      }
    }
  }
}

const libsOf = (trial, plan) => [trial.libs.get(plan.here.id), trial.libs.get(plan.there.id)];
const whole = async (before, after, held, renamed = (x) => x) => { const ds = []; for (const h of held) ds.push(m.compare(await m.standingOf(before, h, NOW), await m.standingOf(after, h, NOW), NOW, renamed)); return { differences: ds, same: ds.every((d) => d.length === 0) }; };
/* == 8. Dice ================================================================================================================================ */

async function dice(seeds) {
  const failed = [];
  for (const seed of seeds) {
    const r = random(seed * 31);
    const made = madeUpWorld({ seed, covers: 0.4, across: 0.2 });
    const w = await furnish(await baseOf(rich(made.doc), HERE));
    const lib = reading(w.lib);
    w.towers = made.facts.towers.map(w.at);
    const people = await learners(lib, w);
    const pick = seed % 3 === 0 ? { towers: w.towers.filter(() => r() < 0.4) } : seed % 3 === 1 ? { regions: [`h:${Math.floor(r() * 3)}`] } : { tags: [w.at('@mu/tag/red')], towers: w.towers.filter(() => r() < 0.1) };
    const plan = await m.planCut(lib, { name: 'Other', handle: 'other', ...pick }, { name: 'Made up', at: CUT_AT });
    assert.deepEqual(plan.refused, [], `seed ${seed}`);
    const cut = await m.tryPlan([lib], plan, people, NOW);
    if (!cut.same) { console.log(`seed ${seed}, cut ${JSON.stringify(pick).slice(0, 60)}\n${wrong(cut)}`); await explain([lib], [...cut.libs.values()], people, cut); }
    const [a, b] = libsOf(cut, plan);
    const join = await m.planJoin(a, b, { nameA: 'Made up', nameB: 'Other', at: '2026-12-26T11:59:30.000Z' });
    assert.deepEqual(join.refused, [], `seed ${seed}, joining: ${JSON.stringify(join.clashes.slice(0, 3))}`);
    const back = await m.tryPlan([a, b], join, people, NOW);
    const round = await whole([lib], [back.libs.get(HERE)], people);
    if (!round.same) { console.log(`seed ${seed}, joined again\n${wrong(round)}`); await explain([lib], [...back.libs.values()], people, round); }
    console.log(`     seed ${seed}: ${plan.towers.here.length} + ${plan.towers.there.length} towers, cut ${cut.same}, joined ${back.same}, as before ${round.same}`);
    if (!cut.same || !back.same || !round.same) failed.push(seed);
  }
  return failed;
}
if (process.argv[2] === 'seeds') {
  const [from, to] = process.argv[3].split('-').map(Number);
  const failed = await dice(Array.from({ length: (to ?? from) - from + 1 }, (_, i) => from + i));
  await rm(workspace, { recursive: true, force: true });
  console.log(failed.length === 0 ? 'all the same' : `failed: ${failed.join(', ')}`);
  process.exit(failed.length === 0 ? 0 : 1);
}

/* == 1. The same before, after, and after joining again ============================================================================= */

const small = madeUpWorld({ seed: 3 });
const w1 = await furnish(await baseOf(rich(small.doc), HERE));
const lib1 = reading(w1.lib);
w1.towers = small.facts.towers.map(w1.at);
const five = await learners(lib1, w1);
const first = await m.standingOf([lib1], five[4], NOW);
assert.equal(first.length, 1);
assert.equal(first[0].model.towers.size, 24);
const wonBy = [];
for (const held of five) { const s = (await m.standingOf([lib1], held, NOW))[0]; wonBy.push([...s.state.towers.values()].filter((x) => x.conquered).length); }
console.log(`     towers won by the five: ${wonBy.join(', ')}`);
assert.ok(new Set(wonBy).size >= 3, 'the learners differ');

const region2 = m.readSettings(lib1.settingsEntry().data) && lib1.settingsEntry().data.mapHints.regions[1].name;
const choice = { name: 'Rivers', handle: 'rivers', regions: ['h:1'] };
const plan1 = await m.planCut(lib1, choice, { name: 'Made up', at: CUT_AT });
assert.deepEqual(plan1.refused, []);
assert.deepEqual([...plan1.towers.there].sort(), small.facts.regions[1].map(w1.at).sort(), region2);
const cut1 = await m.tryPlan([lib1], plan1, five, NOW);
if (!cut1.same) { console.log(wrong(cut1)); await explain([lib1], cut1.libs.values(), five, cut1); }
assert.ok(cut1.same, 'after the cut');
ok(`cut of 24 towers (${plan1.towers.here.length} + ${plan1.towers.there.length}), five learners: every tower, place and value as before`);

const [a1, b1] = libsOf(cut1, plan1);
const join1 = await m.planJoin(a1, b1, { nameA: 'Made up', nameB: 'Rivers', at: '2026-12-26T11:59:30.000Z' });
if (join1.refused.length > 0) console.log(join1.refused, join1.clashes.slice(0, 5));
assert.deepEqual(join1.refused, []);
const back1 = await m.tryPlan([a1, b1], join1, five, NOW);
if (!back1.same) { console.log('JOIN from the two\n' + wrong(back1)); await explain([a1, b1], [...back1.libs.values()], five, back1); }
assert.ok(back1.same, 'after joining');
/* … and against the world as it was before anything happened. */
const round1 = await whole([lib1], [back1.libs.get(HERE)], five);
if (!round1.same) { console.log('JOIN from the first\n' + wrong(round1)); await explain([lib1], [...back1.libs.values()], five, round1); }
assert.ok(round1.same, 'after cut and join as at the beginning');
ok('joined again: as the two, and as the one before');

/* == 1b. Written between the last look and the commit ================================================================================== */

{
  const seen = '2027-01-01T00:00:00.0000000Z', after = '2027-01-01T00:00:00.4000000Z';
  const q = small.facts, [north, south] = [plan1.towers.there[0], plan1.towers.here[0]];
  assert.ok(q !== undefined);
  let n = 0;
  const entry = (data, kind = 'entity', createdAt = after) => ({ id: idNo(9000 + (n += 1)), libraryId: '', kind, data, version: 1, epoch: 1, createdAt, updatedAt: createdAt, publishedAt: null, publishedAs: null });
  const question = (about, more = {}, at_) => entry({ form: 'one', prompt: 'Written late', about: [about], options: ['a', 'b'], correct: [0], _kinds: ['question'], ...more }, 'entity', at_);
  const ids = (list) => list.map((x) => x.entry.id);
  const there = b1.store.all(), here = a1.store.all();
  const named = here.find((e) => e.data._ref !== undefined && (e.data._kinds ?? []).includes('question') && !there.some((x) => x.id === e.id) && !plan1.lists.copies.some((c) => c.of === e.id || c.id === e.id));
  /* A cut. */
  const record = { what: 'cut', seen, newIds: plan1.newIds };
  const goes = question(north, { covers: [named.id] }), stays = question(south), remark = entry({ about: [goes.id], text: 'Unclear' }, 'feedback'), early = question(north, {}, seen);
  const old = [...here, goes, stays, remark, early], at_ = { old: HERE, next: b1.libraryId };
  const late = m.lateOf(record, old, there, at_);
  assert.deepEqual(ids(late).sort(), [goes.id, remark.id].sort(), 'the question to a tower that went, and the remark on it');
  assert.deepEqual(late.find((x) => x.entry === goes).data.covers, [`@@made-up:@${named.data._ref}`]);
  assert.equal(late.find((x) => x.entry === remark).data, remark.data, 'as it lies there');
  assert.deepEqual(m.lateOf(record, old.filter((e) => e !== goes && e !== remark), [...there, goes, remark], at_), [], 'the second time there is nothing');
  assert.deepEqual(m.lateOf({ ...record, seen: undefined }, old, there, at_), []);
  assert.deepEqual(m.lateOf(record, [...here, ...plan1.lists.copies.map((c) => ({ ...lib1.store.own(c.of), id: c.id, createdAt: after }))], there, at_), [], 'what the plan made itself stays');
  /* A join: everything goes, a copy is its original again, a name across is one of here. */
  const whole_ = back1.libs.get(HERE).store.all(), twin = plan1.lists.copies.find((c) => c.kind === 'entity' && b1.store.own(c.id) !== undefined && back1.libs.get(HERE).store.own(c.id) === undefined);
  const back = question(north, { covers: [twin.id, `@@made-up:@${named.data._ref}`] });
  const all = m.lateOf({ what: 'join', seen, newIds: join1.newIds }, [...(back1.libs.get(b1.libraryId)?.store.all() ?? []), back, early], whole_, { old: b1.libraryId, next: HERE });
  assert.deepEqual(ids(all), [back.id]);
  assert.deepEqual(all[0].data.covers, [twin.of, named.id]);
}
ok('written between the last look and the commit: it follows its tower, cutting and joining, and only once');

/* == 2. Every rule by itself ============================================================================================================ */

{
  const at = w1.at, t = (i) => at(`@mu/t${i}`);
  const there1 = b1, common1 = cut1.libs.get(plan1.common.id);
  const all = [a1, there1, common1];
  const holder = (id) => all.filter((l) => l.store.own(id) !== undefined);
  for (const e of lib1.store.all()) {
    const at_ = holder(e.id);
    assert.equal(at_.length, 1, `${e.kind} ${e.data._ref ?? e.id} lies in ${at_.length} bases`);
    const now = at_[0].store.own(e.id);
    assert.equal(now.kind, e.kind);
    if (e.data._ref !== undefined) assert.equal(now.data._ref, e.data._ref, 'the lasting name stays');
  }
  assert.equal(new Set(plan1.moves.map((x) => x.entryId)).size, plan1.moves.length);
  for (const p of plan1.parts) for (const s of p.save) { const had = lib1.store.own(s.id); assert.equal(s.version, had?.version ?? 0, 'the version it was read with'); }
  for (const x of plan1.moves) { const e = lib1.store.own(x.entryId); assert.equal(x.version, e.version); assert.equal(x.from, HERE); }
  ok('ids, kinds, lasting names: everything is in exactly one base, with the version it was read with');

  const where = (id) => holder(id)[0].libraryId;
  const tpl = at('@mu/tpl');
  assert.equal(where(tpl), common1.libraryId);
  for (const l of [a1, there1]) assert.ok((await l.cards('learn')).cards.some((c) => c.template === tpl), 'cards of the template in both worlds');
  assert.deepEqual(a1.store.own(w1.strange).data, lib1.store.own(w1.strange).data);
  ok('a template keeps its id in the common base and makes cards in both worlds; what nobody knows stays, untouched');

  const deps = (l) => l.settings().dependencies.map((d) => [d.parent, d.child]);
  assert.equal(a1.store.own(t(3)).data.above, undefined);
  const has = (list, parent, child) => assert.ok(list.some(([p, c]) => p === parent && c === child), `${parent} → ${child} in ${JSON.stringify(list)}`);
  has(deps(there1), '@@made-up:@mu/t3', t(13)); has(deps(a1), '@@rivers:@mu/t8', t(20));
  has(deps(there1), '@@made-up:@mu/t5', t(11)); has(deps(a1), '@@rivers:@mu/t9', t(19)); has(deps(a1), t(1), t(7));
  assert.ok(!deps(there1).some(([, c]) => c === t(7)));
  ok('"down" and dependencies across: the world of the later tower says it');

  /* Every reference leads somewhere: a plain one in this world or its sources, one across to a thing of the other. */
  const other = new Map([['made-up', a1], ['rivers', there1]]);
  let crossing = 0;
  for (const l of all) for (const e of l.store.all()) {
    if (['settings', 'importlog', 'strange'].includes(e.kind)) continue;
    m.eachRef(e.data, (r) => {
      if (r.token.startsWith('@@')) {
        const [, handle, ref] = /^@@([^:]+):(.+)$/.exec(r.token);
        const w = other.get(handle);
        assert.ok(w !== undefined && (w.byImportRef(ref, 'entity') ?? w.byImportRef(ref) ?? w.store.own(ref)) !== undefined, `${r.token} in ${e.kind} ${e.data._ref} (${r.field})`);
        crossing += 1;
      } else if (m.isId(r.token) && lib1.entry(r.token) !== undefined) assert.ok(l.entry(r.token) !== undefined || l === common1, `${e.kind} ${e.data._ref}: ${r.field} names ${lib1.entry(r.token).data._ref} of the other world`);
    });
  }
  assert.ok(crossing > 10);
  for (const l of [a1, there1]) for (const f of l.docs('flow')) for (const n of f.data.graph.nodes) if (typeof n.config?.of === 'string') assert.ok(l.entry(n.config.of) !== undefined, 'a step shows what its own world has');
  ok(`${crossing} references across, each to a thing that is there; every step of every path in its own world`);

  const both = [at('@mu/both'), at('@mu/both2')];
  assert.deepEqual([...plan1.lists.between].map((x) => x.id).sort(), [...both].sort());
  for (const id of both) {
    const copy = plan1.lists.copies.find((c) => c.of === id);
    const o = holder(id)[0], c = holder(copy.id)[0];
    assert.notEqual(o.libraryId, c.libraryId);
    assert.equal(c.store.own(copy.id).data._ref, o.store.own(id).data._ref);
    assert.ok(JSON.stringify(c.store.own(copy.id).data.covers).includes('@@'), 'the copy covers its original');
    assert.ok(JSON.stringify(o.store.own(id).data.covers).includes('@@'), 'and the other way round');
    const cards = async (l, q) => (await l.cards('learn')).cards.filter((x) => x.question === q).map((x) => x.fingerprint);
    assert.deepEqual(await cards(c, copy.id), await cards(lib1, id), 'the same card, by its fingerprint');
  }
  for (const l of [a1, there1]) assert.deepEqual(l.store.all().filter((e) => e.kind === 'entity' && e.data.group === 'mu/pair').map((e) => e.data._ref).sort(), ['mu/pair-a', 'mu/pair-b']);
  for (const ref of ['@mu/s/shared', '@mu/s/loose']) for (const l of [a1, there1]) assert.ok(l.byImportRef(ref, 'entity') !== undefined, `${ref} on both sides`);
  ok('questions of both sides, variants of one question, shared slides: one on each side, under one name');

  for (const id of [w1.look, w1.kit, w1.graphic, w1.reward, at('@mu/tag/red'), at('@mu/place/school'), at('@mu/topic')]) assert.equal(where(id), common1.libraryId);
  assert.equal(where(at('@mu/place/far')), there1.libraryId);
  assert.deepEqual([where(w1.feedback[0]), where(w1.feedback[1]), where(w1.feedback[2])], [HERE, there1.libraryId, there1.libraryId]);
  for (const l of [a1, there1]) {
    const v = l.docs('view').find((d) => String(d.data.forClass).toLowerCase() === CLASS);
    assert.ok(v !== undefined, 'the view of the class');
    /* What it chose on the other side stays written: a view without any choice would show the whole world. */
    const { places } = v.data.landscape.only;
    assert.deepEqual([places.length, places.filter((x) => l.isOwn(x)).length, places.filter((x) => x.startsWith('@@')).length], [2, 1, 1]);
  }
  assert.equal(there1.store.own(t(12)).data.picture.library, HERE);
  assert.equal(plan1.lists.files, 1);
  ok('looks, kits, graphics, rewards, tags in the common base; feedback with its thing; a view of the class in both; files say where they lie');

  const sHere = a1.settings(), sThere = there1.settings(), raw = (l) => l.settingsEntry().data;
  assert.deepEqual([sHere.handle, sThere.handle], ['made-up', 'rivers']);
  assert.deepEqual(raw(a1).movedTo, [{ id: there1.libraryId, at: CUT_AT }]);
  assert.equal(raw(there1).from[0].id, HERE);
  assert.equal(raw(there1).from[0].was['h:0'], 'h:1');
  assert.deepEqual(sHere.groups, sThere.groups); assert.equal(sHere.groups.length, 1);
  assert.deepEqual(raw(common1)[m.COMMON_OF], [HERE, there1.libraryId]); assert.equal(raw(common1).purpose, 'work');
  for (const l of [a1, there1]) assert.ok(l.settings().sources.some((s) => s.id === common1.libraryId));
  assert.equal(raw(a1).mapHints.regions.length, 3); assert.equal(raw(there1).mapHints.regions.length, 1);
  const record = a1.store.own(plan1.record.id);
  assert.deepEqual([record.kind, record.data.state, record.data.what], ['importlog', 'moved', 'cut']);
  assert.equal(plan1.record.data.state, 'planned');
  assert.ok(plan1.probe !== null && where(plan1.probe) === there1.libraryId);
  ok('settings: names, group, where it went and came from, the regions keep their numbers, the record says "moved"');

  /* What the author exports afterwards is a file the import takes, and it changes nothing. */
  for (const l of [a1, there1]) {
    const [had, now] = [lib1, l].map((x) => { const p = m.planImport(x, JSON.parse(JSON.stringify(m.exportCourse(x, 'File')))); assert.ok(!('error' in p), p.error); return { blocked: m.importProblems(x, p).blocked, warnings: p.warnings }; });
    assert.deepEqual(now.blocked, []);
    /* It may say what crosses (that a prerequisite binds, whom an answer proves); nothing may be skipped, ignored or without effect. */
    assert.deepEqual(now.warnings.filter((x) => /skipped|ignored|no effect/.test(x) && !had.warnings.includes(x)), [], l.settings().handle);
  }
  ok('exported and imported again: no problem that was not there');

  /* A file from before the cut, or one that says "no sources": the shared base stays, and so does what the cut wrote into the settings. */
  {
    const settings = (list, x = a1) => { const p = m.planImport(x, { format: 'recreatio.cogita.course', version: 1, name: 'File', settings: [list] }); assert.ok(!('error' in p), p.error); return p; };
    for (const sources of [[], null, [{ id: idNo(70), kind: 'books', name: 'Books' }]]) {
      const p = settings({ sources, worlds: [], from: [], movedTo: [], groups: [{ name: 'Another' }] });
      const now = p.docs.find((d) => d.kind === 'settings').data;
      assert.ok(now.sources.some((s) => s.id === common1.libraryId), 'the shared base stays a source');
      assert.ok(p.warnings.some((x) => x.includes(plan1.common.name)), 'and it is said');
      assert.deepEqual([now.movedTo ?? raw(a1).movedTo, now.from ?? raw(a1).from], [raw(a1).movedTo, raw(a1).from]);
    }
    const old = m.planImport(a1, JSON.parse(JSON.stringify(m.exportCourse(lib1, 'File'))));
    const row = { libraryId: there1.libraryId, areaId: AREA, name: 'Rivers', open: false };
    const near = { ...m.readNear(row, there1.store.all().filter((e) => e.kind !== 'worldmap')), map: await m.heightMapOf(there1) };
    const again = old.entities.filter((e) => e.isNew && plan1.towers.there.some((id) => lib1.entry(id).data._ref === (e.marks?._ref ?? e.data._ref)));
    assert.equal(again.length, plan1.towers.there.length, 'the old file brings every tower that went');
    const said = m.homeImportProblems(a1, old, [], (id) => (id === there1.libraryId ? near : undefined));
    assert.ok(said.some((x) => x.includes('Rivers') && x.includes(String(again.length))), `a tower that lives there is not made here again: ${said.join(' / ')}`);
    const own = m.planImport(a1, JSON.parse(JSON.stringify(m.exportCourse(a1, 'File'))));
    assert.deepEqual(m.homeImportProblems(a1, own, [], () => near), []);
  }
  ok('an old file: the shared base stays a source, towers that went away are not made a second time');

  /* The plan knows every entry of the bases it was made for: whatever it does not know was written since, and stops it (run.ts). */
  {
    const counts = (e) => !['importlog', 'worldmap'].includes(e.kind);
    assert.deepEqual(lib1.store.all().filter((e) => counts(e) && !plan1.homes.has(e.id)).map((e) => e.kind), []);
    assert.deepEqual(b1.store.all().filter((e) => counts(e) && !join1.read.has(e.id)).map((e) => e.kind), []);
  }
  ok('nothing in the base that the plan does not know');

  const near = { libraryId: idNo(50), areaId: AREA, name: 'An addition', open: false, known: true, handle: 'more', worlds: [{ id: HERE, handle: 'made-up', name: 'Made up' }], groups: [], home: HERE, from: [], movedTo: [], sessions: new Set(),
    map: { v: 2, at: '', count: 0, ids: [], refs: [], labels: [], xy: [], h: [], needs: [], outer: [[0, '@@made-up:@mu/t12'], [0, '@@made-up:@mu/t1']], proves: [], asks: [], regions: [], coast: [] } };
  const shown = await m.previewCut(lib1, plan1, { nears: [near, { ...near, libraryId: idNo(51), name: 'Another', home: undefined }], held: five[2], now: NOW });
  assert.deepEqual([shown.here.towers.length, shown.there.towers.length, shown.additions.length, shown.neighbours.length], [16, 8, 1, 1]);
  assert.deepEqual(shown.additions[0].things, [t(12)]);
  assert.equal(shown.entries.moved, plan1.moves.length);
  assert.equal(shown.trial.same, true);
  const fresh = shown.findings.flatMap((f) => f.fresh);
  for (const f of fresh) if (f.weight === 'must') console.log('     must:', f.code, f.message);
  assert.equal(fresh.filter((f) => f.weight === 'must').length, 0, 'the cut makes no error');
  console.log(`     moved ${shown.entries.moved}, written anew ${shown.entries.changed}, new ${shown.entries.made}; findings that were not there: ${[...new Set(fresh.map((f) => f.code))].join(', ') || 'none'}`);
  ok('the preview: towers per world, additions and neighbours that name what moves, entries, findings, the trial');
}

/* == 3. Answers after the cut ============================================================================================================== */

{
  const at = w1.at, [LATER, AFTER] = [NOW + HOUR, NOW + 2 * HOUR];
  const cardOf = async (l, q) => (await l.cards('learn')).cards.find((c) => c.question === q);
  const say = async (l, q, when, n) => { const c = await cardOf(l, q); return { id: `later-${n}`, key: c.key, question: c.question, direction: c.direction, fingerprint: c.fingerprint, at: when, correctness: 1 }; };
  const with_ = (held, id, list) => { const h = new Map(held); const p = h.get(id) ?? progress(); h.set(id, { ...p, answers: new Map([...p.answers, ...list.map((a) => [a.id, a])]) }); return h; };
  const known = async (libs, held, q) => { for (const s of await m.standingOf(libs, held, AFTER)) if (s.lib.isOwn(q)) { const g = s.state.groups.get(s.model.questionGroups.get(q)[0]); return (g?.held?.knownUntil ?? 0) > AFTER; } return null; };
  const nobody = new Map([[HERE, progress()]]);
  const [ca, cb, cc] = ['@mu/chain-a', '@mu/chain-b', '@mu/chain-c'].map(at);
  const held = with_(nobody, b1.libraryId, [await say(b1, ca, LATER, 1)]);
  assert.deepEqual([await known(cut1.libs.values(), held, ca), await known(cut1.libs.values(), held, cb), await known(cut1.libs.values(), held, cc)], [true, true, true], 'across and back');
  const copy = plan1.lists.copies.find((c) => c.of === at('@mu/both'));
  const o = [a1, b1].find((l) => l.isOwn(copy.of)), c = [a1, b1].find((l) => l.isOwn(copy.id));
  for (const [l, q, other] of [[o, copy.of, copy.id], [c, copy.id, copy.of]]) assert.equal(await known(cut1.libs.values(), with_(nobody, l.libraryId, [await say(l, q, LATER, 2)]), other), true, 'original and copy prove each other');
  /* What hangs on the number of a region: the rank, the chapter, the goal go to the number it has in the new world, and come back. */
  const old = five[2].get(HERE);
  const [now, again] = [(await m.standingOf(cut1.libs.values(), five[2], NOW)).find((x) => x.lib === b1).progress, (await m.standingOf(back1.libs.values(), five[2], NOW)).find((x) => x.lib.libraryId === HERE).progress];
  for (const k of ['rank', 'chapter']) {
    assert.ok(old.values[`~${k}.h:1`] !== undefined);
    assert.equal(now.values[`~${k}.h:0`], old.values[`~${k}.h:1`]);
    for (const n of [0, 1, 2]) assert.equal(again.values[`~${k}.h:${n}`], old.values[`~${k}.h:${n}`]);
  }
  assert.equal(now.positions.get(`goal:${b1.libraryId}`).step, 'region:h:0');
  assert.equal(again.positions.get(`goal:${HERE}`).step, 'region:h:1');
  ok('ranks, chapters and the goal follow their region, whatever number it has');

  /* What was answered in both worlds since: all of it is there after joining. */
  const people = [];
  for (const held0 of five) {
    let h = held0; let n = 10;
    for (const l of [a1, b1]) { const list = []; for (const x of (await l.cards('learn')).cards.filter((_, i) => i % 7 === 3)) list.push(await say(l, x.question, LATER - n * 1000, (n += 1))); h = with_(h, l.libraryId, list.filter((x) => x.key !== undefined)); }
    people.push(h);
  }
  const apart = [], together = [];
  for (const h of people) { apart.push(await m.standingOf([a1, b1], h, AFTER)); together.push(await m.standingOf(back1.libs.values(), h, AFTER)); }
  for (const [i, list] of apart.entries()) for (const s of list) for (const id of s.model.order) if (s.state.towers.get(id).conquered) assert.ok(together[i].some((x) => x.state.towers.get(id)?.conquered), `learner ${i}: ${s.lib.entry(id)?.data._ref} is lost by joining`);
  ok('answers after the cut prove across and back, original and copy each other; nothing won since is lost by joining');

  /* A question of both sides, answered wrong in both worlds: two mistakes in two worlds, never two on the one card it is again. */
  {
    const both = (await a1.cards('learn')).cards.concat((await b1.cards('learn')).cards).map((x) => x.question);
    const twins = plan1.lists.copies.filter((x) => both.includes(x.of) && both.includes(x.id));
    assert.ok(twins.length > 0);
    let stay = 0;
    const later = await m.planJoin(a1, b1, { nameA: 'Made up', nameB: 'Rivers', at: new Date(LATER + HOUR / 2).toISOString() });
    const joined = (await m.tryPlan([a1, b1], later, five, AFTER)).libs;
    for (const [i, held0] of [...five.entries()].filter(([i]) => i === 2 || i === 4)) for (const twin of twins.slice(0, 3)) {
      let h = held0;
      for (const [k, q] of [twin.of, twin.id].entries()) { const l = [a1, b1].find((x) => x.isOwn(q)); h = with_(h, l.libraryId, [{ ...(await say(l, q, LATER - k * 1000, `wrong-${k}`)), correctness: 0 }]); }
      const two = await m.standingOf([a1, b1], h, AFTER), one = await m.standingOf(joined.values(), h, AFTER);
      for (const s of two) for (const id of s.model.order) if (s.lib.isOwn(id) && s.state.towers.get(id).conquered) { stay += 1; assert.ok(one.some((x) => x.state.towers.get(id)?.conquered), `learner ${i}: ${s.lib.entry(id).data._ref} is lost by two mistakes`); }
      const mine = one.find((x) => x.lib.libraryId === HERE).progress.answers;
      assert.equal([...mine.values()].filter((x) => x.id.startsWith('later-wrong') && joined.get(HERE).entry(x.question) !== undefined).length <= 1, true, 'never both mistakes on the card of today');
      const t = await m.tryPlan([a1, b1], later, [h], AFTER);
      assert.ok(t.same, wrong(t));
    }
    assert.ok(stay > 0);
  }
  ok('mistakes on both sides of one question do not add up when the worlds are joined');

  /* EVERY QUESTION IS KNOWN AT LEAST AS WELL AS ON ITS BETTER SIDE, when the two are joined and afterwards while nothing happens. */
  {
    const START = LATER + HOUR, WHEN = START + 12 * DAY;
    const parts = (await Promise.all([a1, b1].map(async (l) => (await l.cards('learn')).cards.map((c) => [l, c])))).flat();
    const answer = (h, l, c, day, correctness) => with_(h, l.libraryId, [{ id: `side-${n7 += 1}`, key: c.key, question: c.question, direction: c.direction, fingerprint: c.fingerprint, at: START + day * DAY, correctness }]);
    let n7 = 0;
    const late = await m.planJoin(a1, b1, { nameA: 'Made up', nameB: 'Rivers', at: new Date(WHEN - HOUR).toISOString() });
    const one = [...(await m.tryPlan([a1, b1], late, [nobody], WHEN)).libs.values()], same = new Map(late.lists.together);
    const known = async (libs, h, name) => {
      const out = new Map();
      for (const s of await m.standingOf(libs, h, WHEN)) for (const g of s.model.groups.values()) {
        if (!g.towers.some((t) => s.lib.isOwn(t))) continue;
        const id = name(g.id), held = s.state.groups.get(g.id)?.held ?? null, had = out.get(id) ?? [0, 0, 0, 0, 0];
        out.set(id, had.map((k, i) => Math.max(k, m.knownessIn(held, WHEN + [0, 1, 7, 30, 300][i] * DAY))));
      }
      return out;
    };
    const atLeast = async (h, what) => {
      const two = await known([a1, b1], h, (g) => g.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, (u) => same.get(u) ?? u)), now = await known(one, h, (g) => g);
      let seen = 0;
      for (const [g, l] of two) for (const [i, k] of l.entries()) if (k >= 0.1) { seen += 1; assert.ok((now.get(g)?.[i] ?? 0) >= k * 0.9999, `${what}: ${g} ${k} -> ${now.get(g)?.[i]} (${i})`); }
      const t = await m.tryPlan([a1, b1], late, [h], WHEN);
      assert.ok(t.same, `${what}: ${wrong(t)}`);
      return seen;
    };
    const twin = plan1.lists.copies.find((c) => parts.some(([, k]) => k.question === c.of) && parts.some(([, k]) => k.question === c.id));
    const [[lo, co], [lc, cc]] = [twin.of, twin.id].map((q) => parts.find(([, k]) => k.question === q));
    /* Right twice far apart here, right in between there: in one row the interval would be half as long. */
    for (const [l, c, l2, c2] of [[lo, co, lc, cc], [lc, cc, lo, co]]) {
      await atLeast(answer(answer(answer(nobody, l, c, 0, 1), l, c, 10, 1), l2, c2, 5, 1), 'right on both sides');
      await atLeast(answer(answer(answer(nobody, l, c, 0, 1), l, c, 3, 1), l2, c2, 5, 0.5), 'right here, partly right there');
      await atLeast(answer(answer(answer(nobody, l, c, 0, 1), l, c, 3, 1), l2, c2, 5, 0), 'right here, wrong there');
      await atLeast(answer(answer(answer(nobody, l, c, 0, 0), l, c, 11, 0.5), l2, c2, 5, 0), 'wrong and partly right');
    }
    /* What proved something in the other world goes on proving it, also when its card is left out now. */
    const across = parts.filter(([l, c]) => (l.store.own(c.question)?.data.covers ?? []).some((v) => typeof v === 'string' && v.startsWith('@@')) && !plan1.lists.copies.some((k) => k.of === c.question || k.id === c.question));
    let still = 0;
    for (const [l, c] of across.slice(0, 4)) {
      const h = answer(nobody, l, c, 11.9, 1), p = h.get(l.libraryId);
      assert.ok(await atLeast(h, 'a proof across') > 0);
      still += await atLeast(new Map([...h, [l.libraryId, { ...p, suspended: new Set([c.key]) }]]), 'a proof across, its card left out');
    }
    assert.ok(still > 0, 'proofs of cards left out');
  }
  ok('joined: every question is known at least as well as on its better side, then and later; proofs across stay');

  /* Cut, learnt, joined, cut again: a question answered in the world between, under its own name, now has a copy; the answer is the copy's, too. */
  {
    const learnt = plan1.lists.copies.filter((x) => b1.isOwn(x.of) && a1.isOwn(x.id));
    const cards = (await b1.cards('learn')).cards, one = learnt.find((x) => cards.some((k) => k.question === x.of));
    assert.ok(one !== undefined, 'a question whose original went');
    const h = with_(nobody, b1.libraryId, [await say(b1, one.of, LATER, 'between')]);
    const back = (await m.tryPlan([a1, b1], await m.planJoin(a1, b1, { nameA: 'Made up', nameB: 'Rivers', at: new Date(LATER + HOUR / 4).toISOString() }), [h], AFTER)).libs;
    const again = await m.planCut(back.get(HERE), choice, { name: 'Made up', at: new Date(LATER + HOUR / 2).toISOString() });
    assert.deepEqual(again.refused, []);
    const twin = again.lists.copies.find((x) => x.of === one.of);
    assert.ok(twin !== undefined, 'it is on both sides again');
    const trial = await m.tryPlan([...back.values()], again, [h], AFTER);
    assert.ok(trial.same, wrong(trial));
    const at = (await m.standingOf(trial.libs.values(), h, AFTER)).find((x) => x.lib.isOwn(twin.id));
    assert.ok([...at.progress.answers.values()].some((x) => x.question === twin.id), 'the copy knows the answer');
  }
  ok('cut, joined, cut again: what was answered in between counts for the copies of today');
}

/* == 4. What refuses, ids that stay, a version that no longer fits ========================================================================= */

{
  const codes = async (c, options = {}, lib = lib1) => (await m.planCut(lib, { name: 'Rivers', handle: 'rivers', regions: ['h:1'], ...c }, { name: 'Made up', at: CUT_AT, ...options })).refused.map((r) => r.code);
  assert.deepEqual(await codes({ regions: [] }), ['nothingChosen']);
  assert.deepEqual(await codes({ regions: ['h:0', 'h:1', 'h:2'] }), ['everythingChosen']);
  assert.deepEqual(await codes({ regions: ['h:1', 'h:9'] }), ['unknownChoice']);
  assert.deepEqual(await codes({ name: ' ' }), ['noName']);
  assert.deepEqual(await codes({ handle: 'Not a handle!' }), ['badHandle']);
  assert.deepEqual(await codes({ handle: 'made-up' }), ['handleTaken']);
  assert.deepEqual(await codes({}, { settled: false }), ['notSettled']);
  assert.deepEqual(await codes({}, { mayWrite: () => false }), ['noWrite']);
  const withSettings = (more, open = []) => {
    const s = new m.MemoryStore(HERE, AREA, true);
    s.adopt(lib1.store.all().map((e) => (e.kind === 'settings' ? { ...e, data: { ...e.data, ...more } } : e)));
    const l = new m.CogitaLibrary(s, false);
    l.setSources(open.map((id) => ({ store: new m.MemoryStore(id, AREA, true), kind: 'knowledge', name: id })));
    return l;
  };
  const ids = (n, from) => Array.from({ length: n }, (_, i) => idNo(from + i));
  const twelve = ids(12, 3000);
  assert.deepEqual(await codes({}, {}, withSettings({ sources: twelve.map((id) => ({ id, kind: 'knowledge', name: 's' })) }, twelve)), ['sourcesFull']);
  assert.deepEqual(await codes({}, {}, withSettings({ sources: twelve.slice(0, 1).map((id) => ({ id, kind: 'knowledge', name: 's' })) })), ['sourceMissing']);
  assert.deepEqual(await codes({}, {}, withSettings({ worlds: ids(40, 4000).map((id, i) => ({ id, handle: `w-${i}`, name: 'w' })) })), ['worldsFull']);
  const refused = await m.planCut(lib1, { name: '', handle: 'rivers', regions: ['h:1'] }, { name: 'Made up' });
  assert.equal(await m.tryPlan([lib1], refused, five, NOW), null);
  ok('refused before anything happens: nothing or everything chosen, names, 12 sources, 40 worlds, no rights, not settled');

  const again = await m.planCut(lib1, choice, { name: 'Made up', at: CUT_AT, newIds: plan1.newIds });
  assert.equal(JSON.stringify([again.moves, again.parts, again.record]), JSON.stringify([plan1.moves, plan1.parts, plan1.record]));
  const touched = new m.MemoryStore(HERE, AREA, true);
  touched.adopt(lib1.store.all().map((e) => (e.id === w1.at('@mu/t9') ? { ...e, version: e.version + 1 } : e)));
  assert.throws(() => m.applyPlan([new m.CogitaLibrary(touched, false)], plan1), /stale/);
  ok('a plan made again with its ids is the same plan, to the letter; an entry somebody changed since stops all of it');
}

/* == 5. A cut of a cut, with a third world ================================================================================================== */

{
  const third = madeUpWorld({ seed: 9, handle: 'third', prefix: 'th', name: 'Third', towers: 18, questions: 40, worlds: [{ id: HERE, handle: 'made-up', name: 'Made up' }],
    outer: [{ handle: 'made-up', towers: small.facts.towers, questions: small.facts.questions.filter((q) => !small.facts.lessonOnly.includes(q)), needs: 0.6, covers: 0.6 }] });
  const wT = await baseOf(third.doc, idNo(2), 'th');
  const libT = reading(wT.lib);
  wT.towers = third.facts.towers.map(wT.at);
  const inT = await learners(libT, wT);
  const held = five.map((h, i) => new Map([...h, ...inT[(i + 2) % 5]]));
  const first = await m.tryPlan([lib1, libT], plan1, held, NOW);
  if (!first.same) { console.log(wrong(first)); await explain([lib1, libT], [...first.libs.values()], held, first); }
  assert.ok(first.same, 'a third world names things of both');
  const [A, B] = libsOf(first, plan1), T = first.libs.get(idNo(2));
  const plan2 = await m.planCut(B, { name: 'Roads', handle: 'roads', towers: small.facts.regions[1].slice(4).map(w1.at) }, { name: 'Rivers', at: '2026-12-26T11:59:20.000Z' });
  assert.deepEqual(plan2.refused, []);
  assert.equal(plan2.common.id, plan1.common.id, 'one common base for all of them');
  assert.equal(plan2.common.isNew, false);
  const second = await m.tryPlan([A, B, T], plan2, held, NOW);
  if (!second.same) { console.log(wrong(second)); await explain([A, B, T], [...second.libs.values()], held, second); }
  assert.ok(second.same, 'after the second cut as after the first');
  const list2 = [...second.libs.values()];
  const all2 = await whole([lib1, libT], list2, held);
  if (!all2.same) { console.log(wrong(all2)); await explain([lib1, libT], list2, held, all2); }
  assert.ok(all2.same, 'after two cuts as before both');
  /* … and joined again, the other way round. */
  const [B2, C2] = libsOf(second, plan2);
  const joinA = await m.planJoin(second.libs.get(HERE), B2, { nameA: 'Made up', nameB: 'Rivers', at: '2026-12-26T11:59:30.000Z' });
  assert.deepEqual(joinA.refused, []);
  const one = await m.tryPlan([second.libs.get(HERE), B2, C2, second.libs.get(idNo(2))], joinA, held, NOW);
  /* The empty base stays among them: it says where the things of "rivers" are, for who still calls them so. */
  const list3 = [HERE, B2.libraryId, C2.libraryId, idNo(2)].map((id) => one.libs.get(id));
  const all25 = await whole([lib1, libT], list3, held);
  if (!all25.same) { console.log(wrong(all25)); await explain([lib1, libT], list3, held, all25); }
  assert.ok(all25.same, 'one of the two joined again');
  const joinB = await m.planJoin(one.libs.get(HERE), one.libs.get(C2.libraryId), { nameA: 'Made up', nameB: 'Roads', at: '2026-12-26T11:59:40.000Z' });
  assert.deepEqual(joinB.refused, []);
  const two = await m.tryPlan(list3, joinB, held, NOW);
  const all3 = await whole([lib1, libT], [two.libs.get(HERE), two.libs.get(idNo(2))], held);
  if (!all3.same) { console.log(wrong(all3)); await explain([lib1, libT], [...two.libs.values()], held, all3); }
  assert.ok(all3.same, 'two cuts, two joins');
  ok('a cut of a cut, beside a third world that names things of all of them; both joined again: as at the beginning');
}

/* == 6. Joining what does not fit ============================================================================================================= */

{
  const change = (lib, f) => { const s = new m.MemoryStore(lib.libraryId, lib.areaId, true); s.adopt(f(lib.store.all())); const l = new m.CogitaLibrary(s, false); l.setSources(lib.sourceList()); return l; };
  const t2 = w1.at('@mu/t2');
  const namesake = change(b1, (list) => [...list, { ...list.find((e) => e.id === w1.at('@mu/t9')), id: idNo(6000), data: { ...lib1.store.own(t2).data, name: 'Something else' } }]);
  const p = await m.planJoin(a1, namesake, { nameA: 'Made up', nameB: 'Rivers' });
  assert.deepEqual(p.refused.map((r) => r.code), ['sameName']);
  assert.deepEqual(p.clashes.map((c) => [c.name, c.why, c.a, c.b]), [['mu/t2', 'name', t2, idNo(6000)]]);
  const copy = plan1.lists.copies.find((c) => c.kind === 'entity' && c.side === 'there') ?? plan1.lists.copies.find((c) => c.side === 'there' && c.why === 'shown');
  const edited = change(b1, (list) => list.map((e) => (e.id === copy.id ? { ...e, data: { ...e.data, title: 'Changed since' } } : e)));
  const q = await m.planJoin(a1, edited, { nameA: 'Made up', nameB: 'Rivers' });
  assert.deepEqual(q.clashes.map((c) => c.why), ['copy']);
  assert.equal((await m.previewJoin(a1, namesake, p, {})).trial, undefined);
  /* The base that is left: it says where everything went, and holds nothing of a world. */
  const left = back1.libs.get(b1.libraryId);
  assert.deepEqual(left.store.all().filter((e) => !['settings', 'importlog'].includes(e.kind)).map((e) => e.kind), []);
  assert.deepEqual(left.settingsEntry().data.movedTo.map((x) => x.id), [HERE]);
  /* What was cut and joined is what it was, entry by entry (a reference may say the id where it said the name). */
  const now = back1.libs.get(HERE);
  const plainOf = (lib, d) => JSON.stringify(m.mapRefs(d, (r) => { const x = m.ownIdOf(lib)(r.token, r.key); return x === undefined ? undefined : x; }));
  let differ = 0;
  for (const e of lib1.store.all()) {
    const l = now.store.own(e.id) ?? cut1.libs.get(plan1.common.id).store.own(e.id);
    assert.ok(l !== undefined, `${e.kind} ${e.data._ref} is gone`);
    if (e.kind === 'settings' || COMMON.has(e.kind)) continue;
    const { above, covers, ...x } = JSON.parse(plainOf(lib1, e.data)), { above: _a, covers: _c, ...y } = JSON.parse(plainOf(now, l.data));
    if (JSON.stringify(sortKeys(x)) !== JSON.stringify(sortKeys(y))) { differ += 1; if (differ < 4) console.log(`     ${e.kind} ${e.data._ref}\n       ${JSON.stringify(sortKeys(x)).slice(0, 300)}\n       ${JSON.stringify(sortKeys(y)).slice(0, 300)}`); }
  }
  assert.equal(differ, 0);
  ok('one name for two things, or a copy that was changed: stopped and listed; after joining every entry says what it said');
}

/* == 9. Afterwards ============================================================================================================================ */

{
  /* A base that was never cut nor joined: nobody is asked anything, and nothing is another than before all this. */
  {
    const own = [...five[2].values()][0], nobody = () => { throw new Error('asked'); }, learner = { brings: null, holder: { kind: 'local' }, progress: own };
    assert.equal(lib1.settingsEntry().data.from ?? lib1.settingsEntry().data.before ?? lib1.settingsEntry().data.movedTo, undefined);
    assert.equal(m.withFrom(own, { libraryId: HERE, from: [], others: new Map() }), own, 'the very same object');
    await m.along(learner, lib1);
    assert.equal(learner.brings, null, 'the learner of a base without "from" brings nothing');
    assert.equal(m.fromSign(lib1), '');
    assert.equal(await m.backHere(lib1, learner, nobody), undefined, 'and no answer is held back');
    let reads = 0;
    await m.readWithOld({ libraryId: HERE, from: [] }, HERE, null, async () => { reads += 1; return { answers: [], now: '' }; });
    assert.equal(reads, 1, 'a neighbour is read once, as before');
    for (const ref of [idNo(987654), '@nowhere']) { assert.equal(await m.leadOn(lib1, ref, nobody), null); assert.equal(await m.ledTrail(lib1, ['landscape', ref], nobody), null); assert.equal(m.stands(lib1, ref), false); assert.equal(await m.standsNow(lib1, ref, null), null); }
    assert.equal(m.stands(lib1, w1.at('@mu/t1')), true);
    assert.deepEqual(m.neededBy(lib1, [{ libraryId: HERE, name: 'x' }]), []);
    ok('a base without "from": the same object, no question to anybody, nothing held back, no other address');
  }

  /* What is said since the cut goes before what the old world still holds. */
  const t9 = w1.at('@mu/t9'), placed = `~placed.${t9}`, card = (await b1.cards('learn')).cards[0].key;
  const from = m.readFrom(b1.settingsEntry().data);
  const old = progress({ values: { [placed]: 5, '~award.first': 100, streak: 4 }, suspended: new Set([card]) });
  const see = (own, rows = from, there = old) => m.withFrom(progress(own), { libraryId: b1.libraryId, from: rows, others: new Map([[HERE, there]]) });
  assert.equal(see({}).values[placed], 5);
  assert.ok(see({}).suspended.has(card));
  assert.equal(see({ values: { [m.GONE + placed]: 9 } }).values[placed], undefined, 'deleted here: gone, though the old world still has it');
  assert.equal(see({ values: { [m.GONE + placed]: 9, [placed]: 7 } }).values[placed], 7);
  assert.equal(see({ values: { [m.GONE + m.offKey(card)]: 9 } }).suspended.has(card), false, 'a card asked again stays asked');
  assert.equal(see({ values: { '~award.first': 300 } }).values['~award.first'], 100, 'an award keeps its first day');
  const whole_ = [{ ...from[0], whole: true }];
  assert.equal(see({ values: { [placed]: 3 } }, whole_).values[placed], 5, 'joined in whole: a thing that lived there has the word it had there');
  assert.equal(see({ values: { [placed]: 3 } }).values[placed], 3, 'cut out of it: the word said here');
  const once = see({ values: { [placed]: 3 } });
  assert.deepEqual(m.withFrom(once, { libraryId: b1.libraryId, from, others: new Map([[HERE, old]]) }).values, once.values, 'twice is as once');
  ok('deleted, changed, asked again since the cut: that counts, and the old world cannot bring it back');

  /* … and the trial of joining knows it: no false alarm for a card asked again, a value deleted or changed since; a real loss is still seen. */
  {
    const cut0 = five[2].get(HERE), t = plan1.towers.there[0], stays = plan1.towers.here[0];
    const cards = (await b1.cards('learn')).cards.map((c) => c.key), mine = (await a1.cards('learn')).cards.map((c) => c.key);
    const [asked, off] = cards, copy = plan1.lists.copies.find((c) => c.kind === 'entity' && cards.concat(mine).includes(c.of) && cards.concat(mine).includes(c.id));
    const [origin, twin] = b1.isOwn(copy.of) ? [b1, a1] : [a1, b1];
    assert.ok(origin.isOwn(copy.of) && twin.isOwn(copy.id));
    const old = { ...cut0, suspended: new Set([asked, mine[0], copy.of]), values: { ...cut0.values, [`~placed.${t}`]: 11, [`~placed.${stays}`]: 12, '~mine.colour': 3 } };
    const here = { ...old, values: { ...old.values, [m.GONE + '~mine.colour']: 9 } };
    delete here.values['~mine.colour'];
    const there = progress({ suspended: new Set([off]), values: { [m.GONE + m.offKey(asked)]: 9, [`${m.GONE}~placed.${t}`]: 9, '~mine.colour': 4 } });
    const at = origin === b1 ? there : here;
    at.values[m.GONE + m.offKey(copy.of)] = 9;
    if (origin === a1) here.suspended.delete(copy.of);
    const held = new Map([[HERE, here], [b1.libraryId, there]]);
    const joined = await m.tryPlan([a1, b1], join1, [held], NOW);
    assert.ok(joined.same, wrong(joined));
    const one = (await m.standingOf(joined.libs.values(), held, NOW)).find((s) => s.lib.libraryId === HERE);
    assert.deepEqual([asked, off, mine[0]].map((k) => one.progress.suspended.has(k)), [false, true, true]);
    /* A question of both sides, left out here and asked again there: one card again, left out — asked, it would take a won tower. */
    assert.equal(one.progress.suspended.has(copy.of), origin === b1);
    for (const s of await m.standingOf([a1, b1], held, NOW)) for (const id of s.model.order) if (s.lib.isOwn(id) && s.state.towers.get(id).conquered) assert.ok(one.state.towers.get(id).conquered, `${lib1.entry(id).data._ref} stays won`);
    assert.equal(m.withFrom({ ...here, values: { ...here.values, [m.GONE + m.offKey(copy.of)]: 10 }, suspended: new Set() }, { libraryId: HERE, from: m.readFrom(joined.libs.get(HERE).settingsEntry().data), others: new Map([[b1.libraryId, there]]) }).suspended.has(copy.of), false, 'asked again after joining: asked');
    assert.deepEqual([one.progress.values[`~placed.${t}`], one.progress.values[`~placed.${stays}`]], [undefined, 12]);
    const bad = { ...one, progress: { ...one.progress, suspended: new Set(), values: {} } };
    const seen = m.compare(await m.standingOf([a1, b1], held, NOW), [bad], NOW).map((d) => `${d.what} ${d.of}`);
    for (const x of [`suspended ${off}`, `suspended ${mine[0]}`, `value ~placed.${stays}`]) assert.ok(seen.includes(x), `${x} would be lost, and is said`);
    ok('the trial of joining: what was asked again, deleted or changed since the cut is no difference; what would be lost is');
  }

  /* An old address leads on: after one cut, after two, after joining; into a closed world it leads nowhere. */
  const worlds = (list) => { const by = new Map([...list].map((l) => [l.libraryId, l])); return (id) => Promise.resolve(by.get(id) ?? null); };
  const open = worlds(cut1.libs.values());
  assert.deepEqual(m.movedFrom(a1), [b1.libraryId]);
  assert.deepEqual(m.movedFrom(lib1), []);
  for (const id of plan1.towers.there) for (const ref of [id, `@${lib1.entry(id).data._ref}`]) { const to = await m.leadOn(a1, ref, open); assert.deepEqual([to?.lib.libraryId, to?.id], [b1.libraryId, id]); }
  assert.equal(await m.leadOn(a1, t9, () => Promise.resolve(null)), null, 'who may not read the new world');
  assert.equal(await m.leadOn(a1, idNo(987654), open), null, 'what was never there');
  assert.deepEqual(await m.ledTrail(a1, ['landscape', t9], open), { libraryId: b1.libraryId, trail: ['landscape', t9] });
  assert.equal(await m.ledTrail(a1, ['landscape', plan1.towers.here[0]], open), null, 'what stayed stays');
  const plan2 = await m.planCut(b1, { name: 'Roads', handle: 'roads', towers: small.facts.regions[1].slice(4).map(w1.at) }, { name: 'Rivers', at: '2026-12-26T11:59:20.000Z' });
  const twice = m.applyPlan([...cut1.libs.values()], plan2), far = plan2.towers.there[0];
  const at2 = worlds([...cut1.libs.values(), ...twice.values()]);
  assert.equal((await m.leadOn(a1, far, at2))?.lib.libraryId, plan2.there.id, 'cut twice');
  assert.equal(m.emptied(a1), false);
  const left = back1.libs.get(b1.libraryId), again = worlds(back1.libs.values());
  assert.equal(m.emptied(left), true);
  assert.deepEqual(await m.ledTrail(left, ['landscape', t9], again), { libraryId: HERE, trail: ['landscape', t9] });
  assert.deepEqual(await m.ledTrail(left, [], again), { libraryId: HERE, trail: [] });
  assert.equal(await m.ledTrail(left, [], () => Promise.resolve(null)), null);
  for (const [copy, of] of join1.lists.together) { const to = await m.leadOn(left, copy, again); if (left.libraryId === b1.libraryId && b1.store.own(copy) !== undefined && back1.libs.get(HERE).store.own(of) !== undefined) assert.deepEqual([to?.lib.libraryId, to?.id], [HERE, of], 'a copy that fell together again'); }
  ok('an old address leads on after one cut, after two and after joining; nowhere, where one may not read');

  /* Which base may not be deleted: the answers from before the cut lie in the old one, the common one holds what both share. */
  const bases = [[HERE, 'Made up'], [b1.libraryId, 'Rivers'], [idNo(4), 'Else']].map(([libraryId, name]) => ({ libraryId, name }));
  assert.deepEqual(m.neededBy(a1, bases), ['Rivers']);
  assert.deepEqual(m.neededBy(left, bases), ['Made up']);
  assert.deepEqual(m.neededBy(cut1.libs.get(plan1.common.id), bases).sort(), ['Made up', 'Rivers']);
  assert.deepEqual([m.neededBy(lib1, bases), m.neededBy(b1, bases), m.neededBy(a1, bases.slice(2))], [[], [], []]);
  ok('a base others still need says which ones');

  /* What can be chosen, and the choice as towers. */
  const all = m.choosablesOf(await m.readForCut(lib1));
  assert.deepEqual([all.towers.length, all.regions.length], [24, 3]);
  assert.deepEqual([...new Set(all.regions.flatMap((r) => r.towers))].length, 24);
  const red = w1.at('@mu/tag/red'), top = all.tags.find((t) => t.key === w1.at('@mu/tag/all'));
  assert.deepEqual([...top.inside.find((t) => t.key === red).towers].sort(), [2, 10, 11, 12].map((i) => w1.at(`@mu/t${i}`)).sort());
  assert.deepEqual(m.towersOf(all, new Set(['h:1'])).sort(), [...plan1.towers.there].sort());
  assert.equal(m.towersOf(all, new Set([top.key])).length, 6);
  assert.deepEqual(m.towersOf(all, new Set()), []);
  const asTowers = await m.planCut(lib1, { name: 'Rivers', handle: 'rivers', towers: m.towersOf(all, new Set(['h:1'])) }, { name: 'Made up', at: CUT_AT, newIds: plan1.newIds });
  assert.deepEqual(asTowers.moves, plan1.moves);
  ok('regions and topics to choose, each with its towers; the choice as towers makes the same plan');

  /* The record: what is written down, and what is still open. */
  const record = (state) => { const x = new m.MemoryStore(HERE, AREA, true); x.adopt([...lib1.store.all(), { id: plan1.record.id, kind: 'importlog', version: 1, data: { ...plan1.record.data, state } }]); return { store: x }; };
  assert.deepEqual(['planned', 'moved', 'done'].map((s) => m.unfinished(record(s))?.state), ['planned', 'moved', undefined]);
  const [r] = m.recordsOf(record('planned'));
  assert.deepEqual([r.what, r.newIds, r.there.id], ['cut', plan1.newIds, plan1.there.id]);
  ok('the record in the old base says what was begun, with the ids it was planned with');
}

/* == 7. 600 towers ============================================================================================================================== */

if (process.argv[2] !== 'small') {
  const start = Date.now(), took = () => `${((Date.now() - start) / 1000).toFixed(1)} s`;
  const big = madeUpWorld({ ...LARGE, seed: 11 });
  const w = await furnish(await baseOf(rich(big.doc), HERE));
  const lib = reading(w.lib);
  w.towers = big.facts.towers.map(w.at);
  const people = await learners(lib, w, { sample: 0.3 });
  console.log(`     made (${lib.store.all().length} entries): ${took()}`);
  const read = await m.readForCut(lib);
  const t0 = Date.now();
  const plan = m.planCutOf(read, { name: 'Late', handle: 'late', regions: ['h:4', 'h:5', 'h:6', 'h:7'] }, { name: 'Made up', at: CUT_AT });
  const planned = Date.now() - t0;
  assert.deepEqual(plan.refused, []);
  const bytes = plan.parts.map((p) => JSON.stringify(p).length);
  const settingsKB = (data) => Math.round(JSON.stringify(data ?? null).length / 1024), settingsOf = plan.parts.map((p) => p.save.find((s) => s.kind === 'settings'));
  console.log(`     planned in ${planned} ms: ${plan.towers.here.length} + ${plan.towers.there.length} towers, ${plan.moves.length} moves, ${plan.parts.reduce((n, p) => n + p.save.length, 0)} entries written (${Math.round(bytes.reduce((a, b) => a + b, 0) / 1024)} kB), settings ${settingsOf.map((s) => `${settingsKB(s.data)} (before the cut: ${settingsKB(s.data.before)})`).join(' + ')} kB: ${took()}`);
  const cut = await m.tryPlan([lib], plan, people, NOW);
  if (!cut.same) { console.log(wrong(cut)); await explain([lib], [...cut.libs.values()], people, cut); }
  assert.ok(cut.same, '600 towers after the cut');
  console.log(`     tried: ${took()}`);
  const [a, b] = libsOf(cut, plan);
  const join_ = await m.planJoin(a, b, { nameA: 'Made up', nameB: 'Late', at: '2026-12-26T11:59:30.000Z' });
  assert.deepEqual(join_.refused, []);
  const back = m.applyPlan([a, b], join_);
  const round = await whole([lib], [back.get(HERE)], people);
  if (!round.same) { console.log(wrong(round)); await explain([lib], [...back.values()], people, round); }
  assert.ok(round.same, '600 towers after joining');
  ok(`600 towers, 6 000 questions, five learners: the same after the cut and after joining again (${took()})`);
}

/* 3 and 6: a path to both sides, whose questions are copied; 2: placed by a question of both sides. */
assert.deepEqual(await dice([2, 3, 6]), []);
ok('three more worlds, by the dice');

await rm(workspace, { recursive: true, force: true });
console.log(`${passed} passed`);
