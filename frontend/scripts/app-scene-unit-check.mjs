/**
 * ONE ENGINE, EVERY BEHAVIOUR IN KITS (2026-12-20) — pure, without a browser. `pages/motion/scene/` computes what a kit says and
 * knows no subject; here the five scenes of the guide (scripts/fixtures/scenes: blinker, alternating, pouring, christmasdate,
 * gifts) and a kit written in this file (water) are run in time.
 *
 *   1. A kit nobody shipped: water flows out of a tank (a rate, a law, a state, an event) — against the formula. The same two
 *      "parts" as a capacitor and a resistor of the kit „electronics": the same curve, with other names.
 *   2. The five scenes: every author's solution reaches its goal with every element right, the untouched scene does not,
 *      nothing of them is reported as wrong.
 *   3. The blinker: the period against ln 2 · (R1·C1 + R2·C2); without a resistor the LED burns out and stays burnt; a new one is
 *      whole again; without base resistor the transistor is damaged.
 *   4. Alternating current: the capacitor lags behind the source, by the angle atan(2π f R C).
 *   5. Pouring: volumes and amounts add up, the mixture warms up, its state is the one of its pH — not the order of pouring.
 *   6. A field with a date, a slot with a word: right, wrong, not yet — each element on its own; what "take" hands to a finding.
 *   7. Kits by their name: in a base ("kits"), in a question, on a slide, in an export and back, in a page, in check_drawing.
 *   8. What is wrong with a kit is said; a check that has no time left says so and judges nothing.
 *
 *   node scripts/app-scene-unit-check.mjs
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-scene-unit-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { drawingOf } from '${app}pages/motion/drawing';
export { Program } from '${app}pages/motion/liveRun';
export { tryScene, readTrial } from '${app}pages/motion/scene/trial';
export { readSolved } from '${app}pages/motion/scene/deeds';
export { SHIPPED_KITS } from '${app}pages/motion/scene/kits';
export { kitProblems, kitImportWarnings } from '${app}pages/motion/scene/kitCheck';
export { withKits, withKitsEverywhere, kitLookup } from '${app}pages/motion/scene/kitRefs';
export { withinRuns } from '${app}pages/motion/scene/clock';
export { checkInteractive, interactiveSpec, takenValue, takeReadable } from '${app}cogita/interactive';
export { drawingReport, interactiveImportWarnings } from '${app}cogita/interactiveCheck';
export { solutionGiven } from '${app}cogita/sceneTask';
export { questionCard } from '${app}cogita/cards';
export { sceneRunsOf } from '${app}cogita/sceneRuns';
export { planImport, applyImport, exportCourse } from '${app}cogita/json';
export { contentOfLibrary } from '${app}cogita/FlowPlayer';
export { slideGraphicOf } from '${app}cogita/slideGraphics';
export { CogitaLibrary } from '${app}cogita/store';
export { MemoryStore } from '${app}cogita/memoryBase';
export { planPreview } from '${app}preview/previewDoc';
export { checkImport } from '${app}importCheck/registry';
export { recreatioDrawingCheck } from '${app}importCheck/server';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});

globalThis.BroadcastChannel = undefined;
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const near = (a, b, eps, label) => assert.ok(Math.abs(a - b) <= eps, `${label}: ${a} instead of ${b} (±${eps})`);

/* -- a kit of water, written here --------------------------------------------------------------------------------------- */

const WATER = {
  ref: 'lab/water', name: { en: 'Water', de: 'Wasser', pl: 'Woda' },
  sources: [{ what: 'pipe', value: '2', source: 'made up for this check', verified: true }],
  domains: { water: { across: { name: 'h', label: 'Level', unit: 'm' }, through: { name: 'q', label: 'Flow', unit: 'm³/s' }, sorts: ['water'] } },
  kinds: [
    {
      name: 'tank', label: { en: 'Tank', pl: 'Zbiornik' }, box: [40, 60], ports: [{ name: 'out', x: 0, y: 30, sort: 'water' }, { name: 'air', x: 0, y: -30, sort: 'water' }],
      props: [{ name: 'A', value: 3 }, { name: 'h0', value: 10 }],
      state: [{ name: 'full', value: 'h0', rate: 'q / A' }],
      model: { domain: 'water', branches: [{ from: 'out', to: 'air', through: 'q', across: 'u' }], equations: ['u = full'] },
      states: [{ name: 'empty', when: 'full < 0.5', label: { en: 'nearly empty', pl: 'prawie pusty' }, tone: 'warn' }]
    },
    { name: 'pipe', box: [60, 20], ports: [{ name: 'a', x: -30, y: 0, sort: 'water' }, { name: 'b', x: 30, y: 0, sort: 'water' }], props: [{ name: 'K', value: 2 }], can: { edit: ['K'] }, model: { domain: 'water', branches: [{ from: 'a', to: 'b', through: 'q', across: 'u' }], equations: ['u = K * q'] } },
    { name: 'hose', link: { sort: 'pipe', pairs: [['water', 'water']] } }
  ],
  time: { step: 0.01, speed: 1, auto: true }
};
const waterScene = (kits) => ({
  size: [300, 200], elements: [{ type: 'world' }],
  world: {
    kits, things: [
      { id: 't', kind: 'tank', x: 60, y: 100 }, { id: 'p', kind: 'pipe', x: 180, y: 160 },
      { id: 'h1', kind: 'hose', a: 't.out', b: 'p.a' }, { id: 'h2', kind: 'hose', a: 'p.b', b: 't.air' }
    ]
  }
});

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const load = async (name) => JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/scenes', `${name}.json`), 'utf8'));
  const F = Object.fromEntries(await Promise.all(['blinker', 'alternating', 'pouring', 'christmasdate', 'gifts'].map(async (n) => [n, await load(n)])));
  const live = (raw) => m.drawingOf(raw).live;
  const run = (raw, ask = {}) => m.tryScene(live(raw), {}, { seconds: 1, after: 0, measure: [], goal: null, ...ask, solved: ask.solved === undefined ? null : m.readSolved(ask.solved) });
  const value = (r, name) => { const v = r.values.find((x) => x.name === name); assert.ok(v !== undefined, `no value ${name}: ${JSON.stringify(r.values)} ${JSON.stringify(r.problems)}`); return v; };
  const copy = (x) => JSON.parse(JSON.stringify(x));

  /* -- 1 -------------------------------------------------------------------------------------------------------------- */
  {
    const r = run(waterScene([WATER]), { seconds: 12, measure: ['t.full', 'p.q', 'happened(t.empty)'] });
    assert.deepEqual(r.begin.problems, []);
    near(value(r.begin, 't.full').now, 10 * Math.exp(-12 / 6), 0.02, 'the level after 12 s (τ = A·K = 6 s)');
    assert.equal(value(r.begin, 'happened(t.empty)').now, 0);
    const late = run(waterScene([WATER]), { seconds: 20, measure: ['t.full'] });
    const event = late.begin.events.find((e) => e.id === 't' && e.state === 'empty' && e.on);
    near(event.t, 6 * Math.log(20), 0.05, 'when the state „empty" begins (6 s · ln 20)');
    ok('a kit written here: a tank runs empty along exp(−t/τ), its state begins when the formula says so');

    /* No equations, no word about time: a rate alone is enough to run ("time": false — it stands). */
    const decay = { ref: 'lab/decay', name: 'Decay', kinds: [{ name: 'sample', box: [60, 40], state: [{ name: 'h', value: 10, rate: '-0.5*h' }] }] };
    const one = (more) => run({ size: [200, 120], elements: [{ type: 'world' }], world: { kits: [decay], things: [{ id: 's', kind: 'sample', x: 100, y: 50 }], ...more } }, { seconds: 2, measure: ['s.h'] });
    near(value(one({}).begin, 's.h').now, 10 * Math.exp(-1), 0.02, 'a kit with a rate only runs');
    assert.equal(value(one({ time: false }).begin, 's.h').now, 10);
    ok('a kit whose quantities only change by themselves runs without a word about time');

    const rc = run({
      size: [300, 200], elements: [{ type: 'world' }],
      world: {
        kits: ['electronics'], things: [
          { id: 'b', kind: 'battery', U: 5, x: 40, y: 100 }, { id: 'r', kind: 'resistor', R: 1000, x: 150, y: 40 }, { id: 'c', kind: 'foilcap', C: 1000, x: 260, y: 100, turn: 90 },
          { id: 'w1', kind: 'wire', a: 'b.plus', b: 'r.a' }, { id: 'w2', kind: 'wire', a: 'r.b', b: 'c.a' }, { id: 'w3', kind: 'wire', a: 'c.b', b: 'b.minus' }
        ]
      }
    }, { seconds: 1, measure: ['c.u', 'r.i'] });
    assert.deepEqual(rc.begin.problems, []);
    const full = value(rc.begin, 'c.u').now / (1 - Math.exp(-1));
    assert.ok(full > 4 && full <= 5.02, `the capacitor after one τ has 63 % of the battery: ${full}`);
    ok('the kit „electronics" charges a capacitor: 63 % after τ = R·C — the same engine, other words');
  }

  /* -- 2 -------------------------------------------------------------------------------------------------------------- */
  const reports = new Map();
  for (const [name, doc] of Object.entries(F)) {
    for (const [i, q] of (doc.questions ?? []).entries()) {
      const r = m.drawingReport(q);
      assert.deepEqual(r.problems, [], `${name} question ${i}`);
      assert.equal(r.solved, true, `${name} question ${i}: the solution reaches the goal`);
      const spec = m.interactiveSpec(q, () => 0.5);
      const t = spec.sceneTask;
      const trial = m.tryScene(live(q.drawing), spec.fixed, m.readTrial(t.run > 0 ? t.run : 0.5, { goal: t.goal, solved: t.solved, run: t.run, after: t.after }));
      assert.equal(trial.reachable, true, `${name} question ${i}: reachable (${JSON.stringify(trial.problems)})`);
      assert.equal(trial.solution.counts.right, trial.solution.counts.all);
      reports.set(`${name}/${i}`, trial);
      assert.equal(m.checkInteractive(spec, { vars: {} }).correct, false, `${name} question ${i}: the untouched scene is not the answer`);
    }
    for (const [key, scene] of Object.entries(doc.scenes ?? {})) {
      const r = run(scene, { seconds: 3 });
      assert.deepEqual(r.problems, [], `${name} scene ${key}`);
    }
  }
  ok(`the five scenes: ${reports.size} questions solved by their own solution, none by leaving them alone, no problem reported`);

  /* -- 3 -------------------------------------------------------------------------------------------------------------- */
  {
    const q = F.blinker.questions[4];
    const solved = copy(q.sceneTask.solved);
    const period = (r) => value(r.solution, 'period(led1.i)').now;
    const at = (R, C) => { const s = copy(solved); for (const a of s.add) { if (a.kind === 'resistor') a.set.R = R; else a.set.C = C; } return run(q.drawing, { seconds: 6, after: 1, measure: ['period(led1.i)', 'max(led1.i)'], solved: s }); };
    const one = period(at(18000, 47));
    /* Not exactly ln 2 · RC · 2: the capacitor starts from the supply minus the LED, the base switches at 0.6–0.7 V. */
    const simple = Math.log(2) * 2 * 18000 * 47e-6;
    assert.ok(one > simple * 0.6 && one < simple * 1.1, `period ${one} near ${simple}`);
    near(period(at(18000, 22)) / one, 22 / 47, 0.04, 'half the capacitor, half the period');
    near(period(at(10000, 47)) / one, 10 / 18, 0.06, 'a smaller base resistor, a shorter period');
    ok(`the blinker blinks by its parts: ${one.toFixed(2)} s with 18 kΩ and 47 µF, in proportion to R and C`);

    const first = F.blinker.questions[0];
    const bare = run(first.drawing, { seconds: 1, measure: ['max(led1.i)'], solved: { connect: [['bat.plus', 'led1.anode'], ['led1.cathode', 'bat.minus']] } });
    const burnt = bare.solution.events.find((e) => e.id === 'led1' && e.damage === true);
    assert.ok(burnt !== undefined, `the LED burns out: ${JSON.stringify(bare.solution.events)}`);
    assert.ok(Math.abs(value(bare.solution, 'max(led1.i)').max ?? value(bare.solution, 'max(led1.i)').now) > 0.04);
    assert.ok(!bare.solution.events.some((e) => e.id === 'led1' && e.damage === true && e.on === false), 'and stays burnt');

    const p = new m.Program(live(first.drawing), { replay: m.solutionGiven({ ...m.interactiveSpec(first, () => 0.5).sceneTask, solved: m.readSolved({ connect: [['bat.plus', 'led1.anode'], ['led1.cathode', 'bat.minus']] }) }, live(first.drawing), {}).world, measure: ['led1.damaged', 'led1.i'] });
    p.runFor(1);
    assert.equal(p.measured()[0], 1);
    const led = p.world.scene.elements().find((x) => x.id === 'led1');
    p.world.scene.renew(led);
    p.settle();
    assert.equal(p.measured()[0], 0, 'a new LED in its place is whole');
    ok('an LED without a resistor burns out and stays so; put new, it is whole');

    const base = F.blinker.questions[1];
    const wrong = copy(base.sceneTask.solved);
    wrong.add = [];
    wrong.connect = [['p0.p', 'sw.a'], ['sw.b', 't1.b']];
    const hurt = run(base.drawing, { seconds: 2, solved: wrong, goal: base.sceneTask.goal });
    assert.equal(hurt.reachable, false);
    assert.ok(hurt.solution.events.some((e) => e.id === 't1' && e.damage === true), `no resistor at the base: ${JSON.stringify(hurt.solution.events)}`);
    ok('a transistor without its base resistor is damaged — the rule stands in the kit');
  }

  /* -- 4 -------------------------------------------------------------------------------------------------------------- */
  {
    const r = run(F.alternating.scenes.lag, { seconds: 6, after: 2, measure: ['c.u', 'g.b.v - g.a.v', 'period(c.u)', 'max(c.u)', 'max(g.b.v - g.a.v)'] });
    near(value(r.begin, 'period(c.u)').now, 1, 0.02, 'the frequency of the source');
    const x = 2 * Math.PI * 1000 * 220e-6;
    near(value(r.begin, 'max(c.u)').now / value(r.begin, 'max(g.b.v - g.a.v)').now, 1 / Math.sqrt(1 + x * x), 0.02, 'the amplitude 1/√(1 + (ωRC)²)');
    const u = []; const s = [];
    const q = new m.Program(live(F.alternating.scenes.lag), { measure: ['c.u', 'g.b.v - g.a.v', 't'] });
    q.onSample(() => { const [a, b, t] = q.measured(); if (t > 2) { u.push([t, a]); s.push([t, b]); } }, () => undefined);
    q.runFor(5);
    const up = (list) => list.find(([, v], i) => i > 0 && list[i - 1][1] < 0 && v >= 0)[0];
    let lag = up(u) - up(s); if (lag < 0) lag += 1;
    near(lag, Math.atan(x) / (2 * Math.PI), 0.02, 'the capacitor lags by atan(ωRC)');
    ok(`alternating current: the capacitor lags ${(lag * 360).toFixed(0)}° behind the source, as the formula says`);
  }

  /* -- 5 -------------------------------------------------------------------------------------------------------------- */
  {
    const scene = copy(F.pouring.scenes.mix);
    delete scene.world.steps;
    const pour = (act) => run(scene, { seconds: 12, measure: ['base.V', 'base.pH', 'base.temp', 'acid.V', 'max(base.temp)'], solved: { act } });
    const even = pour([{ name: 'drip', a: 'ind', b: 'base' }, { name: 'pour', a: 'acid', b: 'base', value: 40, t: 1 }]);
    near(value(even.solution, 'base.V').now, 80, 0.5, 'volumes add up (three drops count for nothing)');
    near(value(even.solution, 'acid.V').now, 10, 0.5, 'what was poured is missing in the other');
    near(value(even.solution, 'base.pH').now, 7, 0.4, 'as much acid as base: neutral');
    assert.ok(value(even.solution, 'max(base.temp)').now > 23, 'the mixture warms up');
    assert.ok(even.solution.events.some((e) => e.id === 'base' && e.state === 'neutral' && e.on));
    const twice = pour([{ name: 'pour', a: 'acid', b: 'base', value: 25 }, { name: 'pour', a: 'acid', b: 'base', value: 25, t: 2 }]);
    assert.ok(value(twice.solution, 'base.pH').now < 2, '10 ml too much: acidic');
    ok('pouring: volumes, pH 7 at equal amounts, warming, acidic beyond — from the rules of the kit alone');
    const steps = run(F.pouring.scenes.mix, { seconds: 1 }).steps;
    assert.equal(steps.length, 5);
    assert.ok(steps[0].values.length > 0 && steps[4].events.length > 0, 'the steps of the teacher do the same things');
    ok('a step of a scene pours by itself ("do") — the same scene shown and tried');
  }

  /* -- 6 -------------------------------------------------------------------------------------------------------------- */
  {
    const q = F.christmasdate.questions[0];
    const s = copy(q.sceneTask.solved);
    const marks = (solved) => { const r = run(q.drawing, { seconds: 0.5, solved }); return new Map(r.solution.marks.map((x) => [`${x.id}${x.name === undefined ? '' : `.${x.name}`}`, x.status])); };
    assert.ok([...marks(s).values()].every((x) => x === 'right'));
    const off = copy(s);
    off.write['w3.date'] = '24 grudnia';
    delete off.write['e3.date'];
    const seen = marks(off);
    assert.equal(seen.get('w3.date'), 'wrong');
    assert.equal(seen.get('e3.date'), 'open');
    assert.equal(seen.get('w2.date'), 'right');
    const words = copy(s);
    words.write['w3.date'] = '25.12.';
    assert.equal(marks(words).get('w3.date'), 'right', 'a date may be written as one likes');
    ok('the map of the date of Christmas: one wrong date, one missing, the rest right — each element for itself');

    const g = F.gifts.questions[0];
    const gs = copy(g.sceneTask.solved);
    const keys = Object.keys(gs.put);
    const swapped = copy(gs);
    [swapped.put[keys[0]], swapped.put[keys[2]]] = [gs.put[keys[2]], gs.put[keys[0]]];
    const counts = (solved) => run(g.drawing, { seconds: 0.5, solved }).solution.counts;
    const all = counts(gs);
    assert.equal(all.right, all.all);
    assert.ok(counts(swapped).wrong >= 2, `two words in the wrong cells: ${JSON.stringify(counts(swapped))}`);
    const fewer = copy(gs);
    delete fewer.put[keys[0]];
    assert.ok(counts(fewer).open >= 1);
    ok(`the gifts of the Spirit: ${all.all} cells, swapped words are wrong, an empty cell stays open`);

    const b = F.blinker.questions[4];
    const spec = m.interactiveSpec(b, () => 0.5);
    const p = m.takenValue(spec, null, 'period(led1.i)');
    assert.ok(p > 0.8 && p < 1.2, `the measured period for a finding: ${p}`);
    assert.equal(m.takenValue(spec, null, 'r1.R'), 18000);
    assert.equal(m.takenValue(m.interactiveSpec(q, () => 0.5), null, 'w3.content.text') !== null, true);
    for (const bad of ['wobble(led1.i)', 'period(led9.i)', 'speed']) assert.equal(m.takeReadable(spec, bad), false, bad);
    assert.equal(m.takenValue(spec, null, 'period(led9.i)'), null, 'a part nobody built has no value');
    ok('"take": a measured value, the value of a part, the words in a place go into a finding');
  }

  /* -- 7 -------------------------------------------------------------------------------------------------------------- */
  {
    const lib = new m.CogitaLibrary(new m.MemoryStore('lab', 'lab-area'), true);
    const own = waterScene(['@lab/water']);
    const solved = { kits: undefined };
    void solved;
    const doc = {
      format: 'recreatio.cogita.course', version: 1, name: 'Woda',
      kits: [WATER],
      graphics: [{ ref: '@lab/zbiornik', name: 'Zbiornik', drawing: own }],
      flows: [{ ref: '@lab/lekcja', name: 'Lekcja', graph: { nodes: [{ id: 'a', type: 'show', config: { title: 'Sam rysunek', drawing: own } }, { id: 'b', type: 'show', config: { title: 'Grafika', drawing: '@lab/zbiornik' } }, { id: 'koniec', type: 'end' }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'koniec' }] } }],
      entities: [{
        ref: '@lab/pytanie', kinds: ['question'],
        data: { form: 'interactive', prompt: 'Opróżnij zbiornik wolniej', drawing: JSON.stringify(waterScene(['@lab/water'])), sceneTask: { kind: 'build', run: 6, goal: 't.full > 5', solved: { set: { 'p.K': 8 } } } }
      }]
    };
    const plan = m.planImport(lib, doc);
    assert.ok(!('error' in plan), JSON.stringify(plan.error));
    const bad = plan.warnings.filter((w) => /lab\/water|Woda|kit|zestaw/i.test(w));
    assert.deepEqual(bad, [], 'a good kit by its name says nothing');
    await m.applyImport(lib, plan, () => undefined);
    const holds = (drawing) => { const r = run(typeof drawing === 'string' ? JSON.parse(drawing) : drawing, { seconds: 1, measure: ['t.full'] }); return value(r.begin, 't.full').now; };
    const level = 10 * Math.exp(-1 / 6);
    near(holds(lib.namedGraphic('@lab/zbiornik').drawing), level, 0.02, 'a named graphic');
    assert.equal(lib.namedGraphic('@lab/zbiornik').drawing, lib.namedGraphic('@lab/zbiornik').drawing, 'the same drawing as long as the base stands still');
    const { cards } = await lib.cards();
    const card = cards.find((c) => c.answer.form === 'interactive');
    near(holds(card.answer.drawing), level, 0.02, 'a question');
    const content = m.contentOfLibrary(lib, cards);
    const flow = lib.docs('flow')[0];
    const step = flow.data.graph.nodes.find((n) => n.id === 'a');
    near(holds(m.slideGraphicOf(step.config.drawing, content.graphic, () => JSON.stringify(step.config.drawing), content.withKits).raw), level, 0.02, 'a slide with its own drawing');
    ok('a kit of the base by its name: in a graphic, a question, a slide');

    const out = m.exportCourse(lib, 'Woda');
    assert.equal(out.kits.length, 1);
    assert.equal(out.kits[0].ref, '@lab/water');
    assert.deepEqual(out.kits[0].kinds, WATER.kinds);
    assert.deepEqual(out.graphics[0].drawing.world.kits, ['@lab/water'], 'the scene still names it');
    const again = m.planImport(lib, copy(out));
    assert.ok(again.docs.filter((d) => d.kind === 'kit').every((d) => !d.isNew), 'imported again it is the same kit');
    const empty = new m.CogitaLibrary(new m.MemoryStore('lab2', 'lab-area'), true);
    await m.applyImport(empty, m.planImport(empty, copy(out)), () => undefined);
    near(holds(empty.namedGraphic('@lab/zbiornik').drawing), level, 0.02, 'in another base');
    ok('out and in again: the kit keeps its name, its words and its scenes');

    const page = { format: 'recreatio/page', version: 1, title: 'Woda', kits: [WATER], modules: [{ kind: 'animation', config: { drawing: JSON.stringify(waterScene(['@lab/water'])) } }] };
    const pp = m.planPreview({ doc: page });
    const config = JSON.stringify(pp.content.parts[0].config);
    assert.ok(config.includes('q / A'), 'the page carries the kit inside its scene');
    const checked = await m.checkImport('page', page);
    assert.ok(!(checked.warnings ?? []).some((w) => /kits/.test(JSON.stringify(w))), JSON.stringify(checked.warnings));
    ok('a page brings its own kits along');

    const dict = {};
    const said = JSON.parse(await m.recreatioDrawingCheck(JSON.stringify({ drawing: own, kits: [WATER], devices: ['phone'], lang: 'pl', maxBoxes: 0, run: { seconds: 2, measure: ['t.full'], goal: 't.full > 1' } }), JSON.stringify(dict)));
    near(said.trial.begin.values[0].now, 10 * Math.exp(-2 / 6), 0.02, 'check_drawing with run and kits');
    assert.equal(said.trial.begin.goal, true);
    const inDoc = await m.checkImport('knowledge-base', copy(doc), { run: 2 });
    const named = inDoc.runs.scenes.map((x) => x.kind).sort();
    assert.deepEqual(named, ['graphic', 'question', 'slide', 'slide'].filter((k, i, a) => a.indexOf(k) === i || named.filter((x) => x === k).length > 1), JSON.stringify(inDoc.runs));
    const asked = inDoc.runs.scenes.find((x) => x.kind === 'question');
    assert.equal(asked.reachable, true, JSON.stringify(asked));
    ok('check_drawing runs a scene for so many seconds; check_import runs every scene of a document');
  }

  /* -- 8 -------------------------------------------------------------------------------------------------------------- */
  {
    for (const [name, kit] of Object.entries(m.SHIPPED_KITS)) assert.deepEqual(m.kitProblems(kit), [], `the kit ${name}`);
    ok(`the ${Object.keys(m.SHIPPED_KITS).length} kits of the app: nothing wrong with them`);
    const broken = copy(WATER);
    broken.kinds[0].state[0].rate = 'q / Area';
    broken.kinds[1].model = { use: 'tube' };
    const said = m.kitImportWarnings([{ data: broken }]).join('\n');
    assert.match(said, /Area/);
    assert.match(said, /tube/);
    assert.match(m.kitImportWarnings([{ data: { ...WATER, ref: 'electronics' } }]).join('\n'), /@electronics/);
    const taken = copy(WATER);
    taken.kinds[0].state[0].name = 'level';
    assert.match(m.kitProblems(taken).join('\n'), /level/, 'a name the scene writes into');
    assert.match(m.kitImportWarnings([{ data: { name: 'X', kinds: [] } }]).join('\n'), /kinds/);
    const lost = m.kitProblems({ ref: 'x', kinds: WATER.kinds });
    assert.ok(lost.length > 0, 'a domain nobody describes');
    ok('what is wrong with a kit is said: an unknown name, a missing behaviour, a name that is taken, nothing in it');

    const entities = F.blinker.questions.map((q, i) => ({ id: `q${i}`, kinds: ['question'], data: q }));
    const all = m.interactiveImportWarnings({ entities });
    assert.ok(!all.some((w) => /check_drawing/.test(w)));
    const cut = m.withinRuns(1, () => m.interactiveImportWarnings({ entities }));
    assert.equal(cut.filter((w) => /check_drawing/.test(w)).length, 1, 'no time: said once, with the names');
    assert.ok(!cut.some((w) => w.includes('nie osiąga') || w.includes('cogitaScene')), JSON.stringify(cut));
    ok('a check without time left says what it could not try — and calls nothing wrong');
  }

  console.log(`\n${passed} groups ok`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
