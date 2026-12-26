/**
 * 2026-12-26 — THE WORLD TO CUT AND ITS LEARNERS (`app-worlds-cut-check.mjs`, and the drive through a real service): `madeUpWorld` with everything in it
 * that a cut could tear, and five learners who have everything that can be kept. `m`: the app, bundled (the exports the check names).
 */
import assert from 'node:assert/strict';
import { madeUpAnswers, random } from './madeUpWorld.mjs';

const HOUR = 3_600_000, DAY = 24 * HOUR;
export const idNo = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

export function worldToCut(m, { NOW, AREA, FILE = idNo(777), CLASS = idNo(888) }) {
/* -- A world with everything in it ------------------------------------------------------------------------------------------------- */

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
  w.kit = await put('kit', { name: 'Blocks', blocks: [] });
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

return { rich, baseOf, furnish, reading, progress, learners };
}
