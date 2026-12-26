/**
 * 2026-12-26 — CUTTING A WORLD AND JOINING TWO (documentation/COGITA-WORLDS.md, 4d; `cogita/worlds/cut/`), without a browser and without a
 * service, on made-up worlds (`lib/madeUpWorld.mjs`) with everything in them that a cut could tear:
 *   1. 24 towers, five learners: tower by tower, place by place, value by value the same before, after the cut, and after joining again;
 *   2. every rule by itself: ids and lasting names, templates, unknown kinds, "down" and dependencies, questions of both sides, shared
 *      slides, tags, looks, class views, feedback, files, the settings of the three bases;
 *   3. answers given after the cut: they count where they counted, also after joining;
 *   4. what refuses before anything happens; the same ids when a plan is made anew; a version that no longer fits;
 *   5. a cut of a cut, with a third world that names things of the first;
 *   6. joining: equal names for different things, a copy that was changed;
 *   7. 600 towers, 6 000 questions, 8 regions, 20 stories, 10 laboratories, 5 learners.
 *
 *   node scripts/app-worlds-cut-check.mjs            (`small`: without 7)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { LARGE, madeUpAnswers, madeUpWorld, random } from './lib/madeUpWorld.mjs';

const workspace = process.env.CUT_BUNDLE ?? await mkdtemp(join(tmpdir(), 'app-worlds-cut-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/worlds/cut/plan';
export * from '${app}cogita/worlds/cut/tryCut';
export * from '${app}cogita/worlds/cut/preview';
export * from '${app}cogita/worlds/cut/from';
export * from '${app}cogita/worlds/cut/refs';
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary, readSettings } from '${app}cogita/store';
export { setClassView, saveWorldPreset } from '${app}cogita/classes/subWorld';
export { EMPTY_PROGRESS } from '${app}cogita/learn';
export { exportCourse, importProblems, planImport } from '${app}cogita/json';
export { cleanData } from '${app}library/libraryStore';
`);
const T0 = Date.now(), tick = (what) => console.log(`     ${what}: ${((Date.now() - T0) / 1000).toFixed(1)} s`);
if (process.env.CUT_KEEP === undefined) await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
tick('built');
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const HOUR = 3_600_000, DAY = 24 * HOUR;
const NOW = Date.parse('2026-12-26T12:00:00.000Z');
const CUT_AT = '2026-12-26T11:59:00.000Z';
const AREA = '00000000-0000-7000-8000-00000000a000';
const idNo = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const HERE = idNo(1);

/* -- A world with everything in it ------------------------------------------------------------------------------------------------- */

const FILE = idNo(777), CLASS = idNo(888);
/** The document of `madeUpWorld` with what a cut could tear. The towers of the second land are what is cut off most often. */
function rich(doc, p = 'mu') {
  const T = (i) => `@${p}/t${i}`;
  const d = structuredClone(doc);
  const e = (ref) => d.entities.find((x) => x.ref === ref);
  d.kinds.find((k) => k.ref === `@${p}/topic`).fields.push(
    { key: 'above', label: 'Leads to', type: 'ref', to: [`@${p}/topic`], multi: true, prerequisite: 'down' },
    { key: 'tags', label: 'Tags', type: 'ref', to: [`@${p}/tag`], multi: true, tag: 'up' },
    { key: 'where', label: 'Where', type: 'ref', to: [`@${p}/place`] }, { key: 'see', label: 'See also', type: 'ref', to: [`@${p}/topic`], multi: true }
  );
  d.kinds.push(
    { ref: `@${p}/tag`, name: 'Tag', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'upper', label: 'Upper', type: 'ref', to: [`@${p}/tag`], multi: true, tag: 'up' }] },
    { ref: `@${p}/place`, name: 'Place', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] }
  );
  d.entities.push(
    { ref: `@${p}/tag/all`, kinds: [`@${p}/tag`], data: { name: 'Everything' } }, { ref: `@${p}/tag/red`, kinds: [`@${p}/tag`], data: { name: 'Red', upper: [`@${p}/tag/all`] } },
    { ref: `@${p}/tag/blue`, kinds: [`@${p}/tag`], data: { name: 'Blue', upper: [`@${p}/tag/all`] } },
    { ref: `@${p}/place/school`, kinds: [`@${p}/place`], data: { name: 'School' } }, { ref: `@${p}/place/far`, kinds: [`@${p}/place`], data: { name: 'Far away' } }
  );
  for (const i of [2, 10, 11, 12]) e(T(i)).data.tags = [`@${p}/tag/red`];
  for (const i of [3, 18]) e(T(i)).data.tags = [`@${p}/tag/blue`];
  e(T(1)).data.where = `@${p}/place/school`; e(T(9)).data.where = `@${p}/place/school`; e(T(10)).data.where = `@${p}/place/far`;
  e(T(3)).data.above = [T(13)]; e(T(8)).data.above = [T(20)];
  e(T(4)).data.see = [T(14)]; e(T(14)).data.see = [T(4), T(15)];
  const one = (ref, prompt, about, more = {}) => ({ ref, kinds: ['question'], data: { form: 'one', prompt, about, options: ['Left', 'Right', 'Up'], correct: [1], ...more } });
  d.entities.push(
    one(`@${p}/both`, 'Which way do the two topics point?', [T(4), T(12)]), one(`@${p}/both2`, 'Which way do the other two point?', [T(17), T(9)]),
    one(`@${p}/pair-a`, 'How would you say it at home?', [T(5)], { group: `${p}/pair` }), one(`@${p}/pair-b`, 'How would you say it at school?', [T(13)], { group: `${p}/pair` }),
    one(`@${p}/chain-a`, 'Which arrow is the last one of the chain?', [T(15)], { covers: [`@${p}/chain-b`] }), one(`@${p}/chain-b`, 'Which arrow is in the middle of it?', [T(6)], { covers: [`@${p}/chain-c`] }),
    one(`@${p}/chain-c`, 'Which arrow is the first one of all?', [T(9)]),
    { ref: `@${p}/s/shared`, kinds: [`@${p}/slide`], data: { title: 'For both', text: `A slide of both sides, see [[the fourth|${T(3)}]] and [[the last|${T(15)}]].`, about: T(6) } },
    { ref: `@${p}/s/loose`, kinds: [`@${p}/slide`], data: { title: 'For nobody', text: 'A slide that is about nothing, shown on both sides.' } }
  );
  e(`@${p}/t12/s0`).data.text += ` As we saw at [[the third|${T(2)}]].`;
  const showFirst = (flow, slides) => {
    const g = d.flows.find((f) => f.ref === flow);
    const extra = slides.map((of, k) => ({ id: `x${k}`, type: 'show', config: { of } }));
    g.graph.nodes.unshift(...extra);
    extra.forEach((n, k) => g.graph.edges.push({ id: `xe${k}`, from: n.id, out: 'next', to: k + 1 < extra.length ? extra[k + 1].id : g.start, in: 'in' }));
    g.start = 'x0';
  };
  showFirst(`@${p}/f6`, [`@${p}/s/shared`, `@${p}/s/loose`]);
  showFirst(`@${p}/f11`, [`@${p}/s/shared`, `@${p}/s/loose`]);
  /* A path to towers of both sides. */
  const g12 = d.flows.find((f) => f.ref === `@${p}/f12`);
  g12.graph.nodes.splice(1, 0, { id: 'b0', type: 'question', config: { of: `@${p}/both` } });
  g12.graph.edges.push({ id: 'be0', from: 'b0', out: 'right', to: 'end', in: 'in' }, { id: 'be1', from: 'b0', out: 'wrong', to: 'end', in: 'in' });
  g12.graph.edges.find((x) => x.from === 'n0').to = 'b0';
  /* A flash card of every topic, made by a template: progress hangs on the id of the template and on that of the topic. */
  d.templates = [{ ref: `@${p}/tpl`, name: 'Name of a topic', kinds: [`@${p}/topic`], direction: 'say it', graph: {
    nodes: [['a', 'entity', {}], ['b', 'pattern', { text: 'What is it: {0}?', inputs: 1 }], ['c', 'prompt', {}], ['d', 'field', { key: 'name' }], ['e', 'answer.flash', {}], ['f', 'card', {}]].map(([id, type, config], i) => ({ id, type, x: i * 100, y: 0, config })),
    edges: [['a', 'entities', 'b', 'p0'], ['b', 'text', 'c', 'parts'], ['d', 'values', 'e', 'back'], ['c', 'prompt', 'f', 'prompt'], ['e', 'answer', 'f', 'answer']].map(([from, out, to, into], i) => ({ id: `e${i}`, from, out, to, in: into }))
  } }];
  d.settings.dependencies = [{ parent: T(5), child: T(11), kind: 'prerequisite' }, { parent: T(1), child: T(7), kind: 'prerequisite' }, { parent: T(9), child: T(19), kind: 'prerequisite' }];
  d.settings.language = 'en';
  d.classSessions = [{ ref: `@${p}/lesson`, name: 'Monday', items: [
    { id: 'i1', question: `@${p}/q9`, towers: [T(9)], note: 'A vote first.' }, { id: 'i2', slides: [`@${p}/t2/s0`], towers: [T(2)] }, { id: 'i3', question: `@${p}/q1`, towers: [T(1)] }, { id: 'i4', question: `@${p}/q3`, towers: [T(3)] }
  ] }];
  return d;
}

/** A base of a document, and what no file carries: feedback, a class view, things nobody knows. */
async function baseOf(doc, id, p = 'mu') {
  const made = await m.memoryBase(doc, { libraryId: id, areaId: AREA });
  assert.ok(!('error' in made), made.error);
  const lib = made.writer, { store } = lib;
  const at = (ref) => { const x = lib.byImportRef(ref, 'entity') ?? lib.byImportRef(ref); assert.ok(x, `no ${ref}`); return x.id; };
  return { lib, store, at, p };
}
async function furnish(w) {
  const { lib, store, at, p } = w;
  const put = async (kind, data, key) => (await store.save({ kind, data, ...(key === undefined ? {} : { key }) })).id;
  const t = (i) => at(`@${p}/t${i}`);
  w.look = await put('look', { name: 'Quiet', colors: ['#123456'] });
  w.graphic = await put('graphic', { name: 'A drawing', svg: '<svg/>' });
  w.reward = await put('reward', { name: 'Rewards', badges: [{ name: 'All of it', of: t(12) }] });
  w.collection = await put('collection', { name: 'Mixed', list: [t(1), t(12), t(13)] });
  w.revision = await put('revision', { name: 'Evening', collection: w.collection });
  w.strange = await put('strange', { about: t(12), says: 'Nobody knows this kind.' });
  w.feedback = [];
  for (const i of [1, 12]) w.feedback.push(await put('feedback', { target: { kind: 'entry', entity: t(i), label: 'x' }, category: 'wrong', text: 'Look here.', at: '2026-12-01T00:00:00.000Z', state: 'open' }));
  w.feedback.push(await put('feedback', { target: { kind: 'step', flow: at(`@${p}/f12`), step: 'n0', label: 'x' }, category: 'wrong', text: 'And here.', at: '2026-12-01T00:00:00.000Z', state: 'open' }));
  w.classView = await m.setClassView(lib, { areaId: CLASS, name: 'Class 7' }, { tags: [at(`@${p}/tag/red`)], places: [t(1), t(13)], withBase: true }, 'Class 7');
  await store.save({ ...store.own(t(12)), data: { ...store.own(t(12)).data, picture: { file: FILE, type: 'image/png', name: 'a.png' } } });
  return w;
}

/** The base as somebody reads it: an own store, so that nothing is remembered. */
const reading = (lib) => { const s = new m.MemoryStore(lib.libraryId, lib.areaId, true); s.adopt(lib.store.all()); const l = new m.CogitaLibrary(s, false); l.setSources(lib.sourceList()); return l; };

/* -- Learners -------------------------------------------------------------------------------------------------------------------------- */

const progress = (over = {}) => ({ ...m.EMPTY_PROGRESS, ...over });
/** Five learners, each with everything that can be kept: answers (some of them votes, some on the tower's own path), places, values, runs … */
async function learners(lib, w, { sample = 1 } = {}) {
  const { cards } = await lib.cards('learn');
  const context = lib.contextCards === undefined ? [] : [];
  const nameOf = (c) => `${c.entity === undefined ? '' : lib.entry(c.entity)?.data._ref ?? ''}|${c.template === undefined ? '' : 'tpl'}|${c.key.length}|${lib.entry(c.question)?.data._ref ?? ''}`;
  const flows = lib.docs('flow').map((d) => d.id);
  const flowOf = new Map(flows.flatMap((f) => (lib.entry(f).data.graph.nodes ?? []).filter((n) => n.type === 'question').map((n) => [n.config.of, f])));
  const session = lib.docs('classsession')[0]?.id;
  const towers = [...(w.towers ?? [])];
  const placesOf = (await m.readForCut(lib)).world.cardPlaces;
  return [0, 1, 2, 3, 4].map((learner) => {
    const r = random(77 + learner);
    /* The fourth learnt here and there, long ago: under the old rules a tower was also won by what builds on it. */
    const gone = new Set(learner === 3 ? towers.filter(() => r() < 0.45) : []);
    const holds = (a) => learner !== 3 || !(placesOf.get(a.key) ?? []).some((x) => gone.has(x));
    const answers = madeUpAnswers([...cards, ...context], { learner, seed: 5, now: NOW, nameOf }).filter(holds).map((a) => {
      const flow = flowOf.get(a.question.split(':')[0]);
      const x = r();
      return x < 0.05 && session !== undefined ? { ...a, via: session } : x < 0.35 && flow !== undefined ? { ...a, via: flow } : a;
    });
    const positions = flows.filter(() => r() < 0.4 * sample && learner > 0).map((flow) => ({ flow, step: r() < 0.5 ? 'n0' : 'end', visited: ['n0'], at: NOW - Math.round(r() * 20 * DAY), done: r() < 0.5 }));
    positions.push({ flow: `goal:${lib.libraryId}`, step: `region:h:1`, visited: [], at: NOW - DAY });
    const values = {};
    if (learner > 0) {
      for (const t of towers) if (r() < 0.05) values[`~placed.${t}`] = Math.round(NOW - r() * 5 * DAY);
      for (const k of [0, 1, 2]) { values[`~rank.h:${k}`] = 1 + Math.floor(r() * 4); values[`~rank.h:${k}.since`] = NOW - DAY; values[`~chapter.h:${k}`] = NOW - (3 + k) * DAY; }
      for (const lab of lib.docs('worksheet')) values[`~labstage.${lab.id}`] = 2;
      values['~award.first'] = NOW - 9 * DAY; values['~streak.n'] = 4; values.points = 120 + learner;
      const [measure, guards] = [[], [1.5], [2, 4], [30, 100], []][learner];
      if (measure !== undefined) values['~rules.measure'] = NOW - measure * DAY;
      if (guards !== undefined) values['~rules.since'] = NOW - guards * DAY;
      if (towers.length > 0) values[`~gave.run${learner}.${towers[Math.floor(r() * towers.length)]}`] = NOW - 2 * DAY;
    }
    const keys = cards.filter(() => r() < 0.02).map((c) => c.key);
    const runs = towers.filter(() => learner > 1 && r() < 0.2).map((place, k) => ({ id: idNo(900000 + learner * 1000 + k), place, participants: ['p'], startedAt: NOW - 3 * DAY, finishedAt: NOW - 3 * DAY + 60000, cards: 4, firstTry: 3, afterCorrection: 1, attempts: 5 }));
    return new Map([[lib.libraryId, progress({
      answers: new Map(answers.map((a) => [a.id, a])), positions: new Map(positions.map((p) => [p.flow, p])), values, suspended: new Set(keys), runs: new Map(runs.map((x) => [x.id, x]))
    })]]);
  });
}
const COMMON = new Set(['kind', 'template', 'look', 'reward', 'graphic']);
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
if (process.env.CUT_FUZZ !== undefined) {
  const [from, to] = process.env.CUT_FUZZ.split('-').map(Number);
  for (let seed = from; seed <= to; seed += 1) {
    const r = random(seed * 31);
    const made = madeUpWorld({ seed, covers: 0.4, across: 0.2 });
    const w = await furnish(await baseOf(rich(made.doc), HERE));
    const lib = reading(w.lib);
    w.towers = made.facts.towers.map(w.at);
    const people = await learners(lib, w);
    const pick = seed % 3 === 0 ? { towers: w.towers.filter(() => r() < 0.4) } : seed % 3 === 1 ? { regions: [`h:${Math.floor(r() * 3)}`] } : { tags: [w.at('@mu/tag/red')], towers: w.towers.filter(() => r() < 0.1) };
    const plan = await m.planCut(lib, { name: 'Other', handle: 'other', ...pick }, { name: 'Made up', at: CUT_AT });
    if (plan.refused.length > 0) { console.log(seed, plan.refused); continue; }
    const cut = await m.tryPlan([lib], plan, people, NOW);
    if (process.env.CUT_Q) {
      const read = await m.readForCut(lib), q = w.at(`@mu/${process.env.CUT_Q}`), n = (x) => lib.entry(x.split(':')[0])?.data._ref ?? x;
      console.log('covers', q, [...read.model.covers].filter(([g, l]) => g.includes(q) || l.includes(q)).map(([g, l]) => `${n(g)} → ${l.map(n)}`));
      for (const l of cut.libs.values()) { const b = m.readBefore(l.settingsEntry()?.data); console.log(l.libraryId.slice(-3), 'before covers', [...b?.covers ?? []].filter(([g, x]) => g.includes(q) || x.includes(q)).map(([g, x]) => `${n(g)} → ${x.map(n)}`), 'cards', [...b?.cards ?? []].length); }
      console.log('home', plan.homes.get(q), 'towers', (read.model.groups.get(q)?.towers ?? []).map((t) => `${n(t)} ${plan.homes.get(t)}`));
      for (const a of people[Number(process.env.CUT_L ?? 2)].values()) for (const x of a.answers.values()) if (n(x.question) === process.env.CUT_A) console.log(n(x.question), x.at, x.correctness, x.via && n(x.via), plan.homes.get(x.question), 'towers', (read.model.groups.get(read.model.cardGroup.get(x.key))?.towers ?? []).map(n), 'via leads', (read.targets.get(x.via) ?? []).map(n));
    }
    if (!cut.same) { console.log(`SEED ${seed} CUT ${JSON.stringify(pick).slice(0, 60)}\n` + wrong(cut)); await explain([lib], [...cut.libs.values()], people, cut); }
    const [a, b] = libsOf(cut, plan);
    const join = await m.planJoin(a, b, { nameA: 'Made up', nameB: 'Other', at: '2026-12-26T11:59:30.000Z' });
    if (join.refused.length > 0) { console.log(seed, 'JOIN', join.refused, join.clashes.slice(0, 3)); continue; }
    const back = await m.tryPlan([a, b], join, people, NOW);
    const round = await whole([lib], [back.libs.get(HERE)], people);
    if (!round.same) { console.log(`SEED ${seed} ROUND\n` + wrong(round)); await explain([lib], [...back.libs.values()], people, round); }
    console.log(seed, plan.towers.here.length, plan.towers.there.length, cut.same, back.same, round.same);
  }
  process.exit(0);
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

  for (const id of [w1.look, w1.graphic, w1.reward, at('@mu/tag/red'), at('@mu/place/school'), at('@mu/topic')]) assert.equal(where(id), common1.libraryId);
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
  ok('looks, graphics, rewards, tags in the common base; feedback with its thing; a view of the class in both; files say where they lie');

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
  const list3 = [one.libs.get(HERE), one.libs.get(C2.libraryId), one.libs.get(idNo(2))];
  const all25 = await whole([lib1, libT], list3, held);
  if (!all25.same) { console.log(wrong(all25)); await explain([lib1, libT], list3, held, all25); }
  assert.ok(all25.same, 'one of the two joined again');
  const joinB = await m.planJoin(one.libs.get(HERE), one.libs.get(C2.libraryId), { nameA: 'Made up', nameB: 'Roads', at: '2026-12-26T11:59:40.000Z' });
  assert.deepEqual(joinB.refused, []);
  const two = await m.tryPlan([one.libs.get(HERE), one.libs.get(C2.libraryId), one.libs.get(idNo(2))], joinB, held, NOW);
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
  console.log(`     planned in ${planned} ms: ${plan.towers.here.length} + ${plan.towers.there.length} towers, ${plan.moves.length} moves, ${plan.parts.reduce((n, p) => n + p.save.length, 0)} entries written (${Math.round(bytes.reduce((a, b) => a + b, 0) / 1024)} kB), settings ${plan.parts.map((p) => Math.round(JSON.stringify(p.save.find((s) => s.kind === 'settings')).length / 1024)).join(' + ')} kB: ${took()}`);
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

await rm(workspace, { recursive: true, force: true });
console.log(`${passed} passed`);
