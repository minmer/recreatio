/**
 * THE SCENE MODULE (2026-12-18, Part C) — what can be checked without a browser.
 *
 *   1. The reader: ports, connections (ends, pairs, max), permissions (connect, drag, lock), space, kernel, look,
 *      callouts, cards, history, steps with camera and comparison, the drawing's `at`; old drawings parse as before.
 *   2. The network kernel written back: a series circuit (through, across, reading of meters, level), a bridge whose middle
 *      current is exactly 0 and changes sign with a slider, a short circuit and an open switch as states.
 *   3. Connections by hand: allowed pairs, a full port, the same connection twice, a locked element, `allow.connect`;
 *      removing an element takes its connections; undo/redo; replay of a learner's circuit (Cogita) through the rules.
 *   4. The rule kernel: a derivation that makes elements (date plus nine months across a year boundary) and a
 *      transformation that removes them.
 *   5. Layout: a ring scene places every station; order by hand (moveTo, dropped) and the order in a snapshot.
 *   6. The visual language: dots follow strength and sign, still at 0; with reduced motion arrows; colours, widths,
 *      numbers; text size at 330 px; the camera box of a focus step.
 *   7. Task state (scene/task.ts): tapped part, cards on callouts, order, edges with signs, kernel values, differences.
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-scene-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { readWorld, readLive } from '${app}pages/motion/liveModel';
export { Program } from '${app}pages/motion/liveRun';
export { drawingOf, readDrawing, needsLive } from '${app}pages/motion/drawing';
export { balanceDrawing, BALANCE, GEARS } from '${app}pages/motion/liveWorlds';
export { readShot } from '${app}pages/motion/liveThings';
export * as visual from '${app}pages/motion/scene/visual';
export * as camera from '${app}pages/motion/scene/camera';
export * as task from '${app}pages/motion/scene/task';
export * as steps from '${app}pages/motion/scene/steps';
export { LIVE_EXAMPLES } from '${app}pages/motion/liveExamples';
`);
await build({
  entryPoints: [entry],
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty' },
  logLevel: 'error'
});

globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const near = (a, b, eps, label) => assert.ok(Math.abs(a - b) <= eps, `${label}: ${a} vs ${b} (±${eps})`);

/* -- the circuit kit (as a test fixture) -------------------------------------------------------------------------------- */
const pole = (name, x, y, max = 3) => ({ name, x, y, sort: 'pole', max });
const KINDS = [
  { name: 'bateria', label: 'Bateria', props: [{ name: 'U', value: 6, min: 0, max: 12, step: 0.5, unit: 'V', label: 'U' }],
    ports: [pole('minus', -24, 0), pole('plus', 24, 0)], net: { type: 'source', value: 'U', a: 'minus', b: 'plus' }, can: { edit: ['U'], connect: true }, box: [48, 28] },
  { name: 'opornik', label: 'Opornik', props: [{ name: 'R', value: 2, min: 0.1, max: 100, unit: 'Ω', label: 'R' }],
    ports: [pole('a', -24, 0), pole('b', 24, 0)], net: { type: 'resistor', value: 'R' }, can: { edit: ['R'], connect: true, remove: true }, box: [48, 20] },
  { name: 'amperomierz', label: 'Amperomierz', ports: [pole('a', -18, 0), pole('b', 18, 0)], net: { type: 'ammeter' }, can: { connect: true, remove: true }, box: [36, 36] },
  { name: 'woltomierz', label: 'Woltomierz', ports: [pole('a', -18, 0), pole('b', 18, 0)], net: { type: 'voltmeter' }, can: { connect: true, remove: true }, box: [36, 36] },
  { name: 'wylacznik', label: 'Wyłącznik', props: [{ name: 'on', value: 1, min: 0, max: 1, step: 1 }], ports: [pole('a', -20, 0), pole('b', 20, 0)],
    net: { type: 'switch', value: 'on' }, can: { edit: ['on'], connect: true }, box: [40, 20] },
  { name: 'przewod', label: 'Przewód', link: { sort: 'wire', pairs: [['pole', 'pole']] }, can: { connect: true, remove: true } }
];
const w = (id, a, b) => ({ id, kind: 'przewod', a, b });
const circuit = (things, more = {}) => m.drawingOf({
  size: [360, 240], elements: [{ type: 'world' }],
  world: { kinds: KINDS, things, kernel: { type: 'network', units: { through: 'A', across: 'V' } }, look: { flow: { value: 'through' } }, ...more.world },
  ...more.top
});
/* a battery, R1 = 2 Ω and R2 = 4 Ω in series with an ammeter: I = 1 A */
const SERIES = [
  { id: 'b1', kind: 'bateria', x: 60, y: 200 },
  { id: 'r1', kind: 'opornik', x: 120, y: 60, R: 2 },
  { id: 'r2', kind: 'opornik', x: 240, y: 60, R: 4 },
  { id: 'a1', kind: 'amperomierz', x: 300, y: 200 },
  w('w1', 'b1.plus', 'r1.a'), w('w2', 'r1.b', 'r2.a'), w('w3', 'r2.b', 'a1.a'), w('w4', 'a1.b', 'b1.minus')
];

let m;
try {
  m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const env = (p, id) => p.world.get(id).env;

  /* -- 1. the reader -------------------------------------------------------------------------------------------------- */
  {
    const d = circuit(SERIES, { top: { at: 2 }, world: {
      space: { kind: 'free', box: [10, 10, 340, 220], gap: 8 },
      callouts: [{ id: 'k1', to: 'r2', at: [200, 20], text: 'R₂', blank: true }, { to: 'nope' }, { text: 'no target' }],
      cards: [{ id: 'c1', text: 'Opornik' }, { text: '' }],
      history: [{ value: 'a1.reading', label: 'I', unit: 'A' }],
      steps: [{ focus: 'r2', zoom: 3, say: 'Tu' }, { highlight: ['r1', 'r2'], show: ['b1', 'r1', 'r2'] }, { compare: { a: { label: 'A', set: { 'b1.U': 3 } }, b: { label: 'B', set: { 'b1.U': 9 } } } }, 'zle']
    } });
    const world = d.live.world;
    const bat = world.kinds.find((k) => k.name === 'bateria');
    assert.equal(bat.scene.ports.length, 2);
    assert.deepEqual(bat.scene.ports[1], { name: 'plus', x: 24, y: 0, sort: 'pole', max: 3 });
    /* 2026-12-20: the short form "net" is read as a behaviour of the kit „network": a branch minus → plus, its equation, its zero */
    assert.deepEqual([bat.scene.model.branches[0].from, bat.scene.model.branches[0].to, bat.scene.model.reference], ['minus', 'plus', 'minus']);
    assert.equal(bat.scene.model.equations.length, 1);
    assert.ok(bat.props.some((p) => p.name === 'x' && p.quiet), 'implicit x');
    const wire = world.kinds.find((k) => k.name === 'przewod');
    assert.equal(wire.scene.link.sort, 'wire');
    assert.deepEqual(wire.scene.link.pairs, [['pole', 'pole']]);
    assert.equal(wire.scene.connect, true);
    assert.ok(!wire.props.some((p) => p.name === 'x'), 'a connection has no place of its own');
    assert.deepEqual(world.things.find((t) => t.id === 'w2').ends, ['r1.b', 'r2.a']);
    assert.equal(world.scene.space.kind, 'free');
    assert.deepEqual(world.scene.space.box, [10, 10, 340, 220]);
    assert.equal(world.scene.space.options.gap, 8);
    assert.equal(world.scene.unit.domains[0].name, 'network');
    assert.equal(world.scene.unit.units.through, 'A');
    assert.equal(world.scene.callouts.length, 2, 'a callout to an unknown id is read (the import check names it), one without "to" falls');
    assert.equal(world.scene.cards.length, 1);
    assert.equal(world.scene.steps.length, 3);
    assert.deepEqual(world.scene.steps[0].focus, ['r2']);
    assert.equal(world.scene.steps[0].zoom, 3);
    assert.equal(world.scene.steps[1].show.length, 3);
    assert.equal(world.scene.steps[2].compare.b.set['b1.U'], 9);
    assert.equal(d.at, 2);
    /* connections whose ends name nothing fall away; a connection without ends too */
    const bad = circuit([...SERIES, w('w9', 'b1.plus', 'zz.a'), { id: 'w8', kind: 'przewod', a: 'b1.plus' }]);
    assert.ok(!bad.live.world.things.some((t) => t.id === 'w9' || t.id === 'w8'));
    /* old drawings: no scene, nothing new on their kinds and things */
    for (const ex of m.LIVE_EXAMPLES) {
      const old = m.drawingOf(ex.drawing ?? ex.doc ?? ex);
      if (old.live?.world) {
        assert.equal(old.live.world.scene, null, `${ex.key ?? ex.name}: no scene`);
        assert.ok(old.live.world.kinds.every((k) => k.scene === null));
        assert.ok(old.live.world.things.every((t) => t.ends === null && t.text === '' && Object.keys(t.data).length === 0));
      }
      assert.equal(old.at, 0);
    }
    const balance = m.balanceDrawing(1);
    assert.equal(m.drawingOf(balance).live.world.scene, null);
    ok('reader: ports, connections, permissions, space, kernel, look, callouts, cards, history, steps (camera, compare), at; old drawings unchanged');
  }

  /* -- 2. the network kernel written back --------------------------------------------------------------------------- */
  {
    const p = new m.Program(circuit(SERIES).live);
    p.settle();
    /* the ammeter has its realistic 0.01 Ω */
    const I = 6 / 6.01;
    near(m.visual.num(env(p, 'a1').reading), I, 1e-9, 'ammeter reads ≈ 1 A');
    near(m.visual.num(env(p, 'r2').through), I, 1e-9, 'through R2');
    near(m.visual.num(env(p, 'r2').across), 4 * I, 1e-9, 'drop over R2');
    near(m.visual.num(env(p, 'r1').across), 2 * I, 1e-9, 'drop over R1');
    near(Math.abs(m.visual.num(env(p, 'w2').through)), I, 1e-9, 'a wire carries the current');
    assert.equal(env(p, 'r1').state, '');
    assert.equal(p.env.state, '');
    /* a goal through the kernel: a rule reads r2.through */
    const goal = new m.Program(circuit(SERIES, { top: { rules: [{ when: 'abs(a1.reading - r2.through) < 1e-6', goal: true }] } }).live);
    assert.equal(goal.runToEnd(), true, 'goal read through the kernel');
    /* change R1 → the current follows */
    p.workshop.editProp(p.world.get('r1'), 'R', 8);
    p.settle();
    near(m.visual.num(env(p, 'a1').reading), 6 / 12.01, 1e-9, 'after R1 = 8 Ω');
    ok('network kernel: series circuit written back (through, across, reading, state), goals read it, edits recompute');
  }
  {
    /* the bridge: R1/R2 = R3/R4 → middle exactly 0; a slider (var) moves R4 and the sign flips */
    const things = [
      { id: 'b1', kind: 'bateria', x: 40, y: 120 },
      { id: 'r1', kind: 'opornik', x: 120, y: 60, R: 2 }, { id: 'r2', kind: 'opornik', x: 240, y: 60, R: 4 },
      { id: 'r3', kind: 'opornik', x: 120, y: 180, R: 1 }, { id: 'r4', kind: 'opornik', x: 240, y: 180, R: '=rx' },
      { id: 'rm', kind: 'opornik', x: 180, y: 120, R: 1 },
      w('w1', 'b1.plus', 'r1.a'), w('w2', 'b1.plus', 'r3.a'), w('w3', 'r1.b', 'r2.a'), w('w4', 'r3.b', 'r4.a'),
      w('w5', 'r1.b', 'rm.a'), w('w6', 'rm.b', 'r3.b'), w('w7', 'r2.b', 'b1.minus'), w('w8', 'r4.b', 'b1.minus')
    ];
    const at = (rx) => {
      const p = new m.Program(circuit(things, { top: { vars: [{ name: 'rx', value: rx, min: 0.5, max: 4, step: 0.5 }] } }).live);
      p.settle();
      return m.visual.num(env(p, 'rm').through);
    };
    assert.equal(at(2), 0, 'balanced bridge: exactly 0');
    const lo = at(1.5);
    const hi = at(2.5);
    assert.ok(lo !== 0 && hi !== 0 && Math.sign(lo) === -Math.sign(hi), `sign flips: ${lo} / ${hi}`);
    ok('bridge: middle current exactly 0 when balanced, sign flips across the balance');
  }
  {
    /* a short circuit (a wire straight across the battery) and an open switch are states, never crashes */
    const short = new m.Program(circuit([{ id: 'b1', kind: 'bateria', x: 60, y: 120 }, w('w1', 'b1.plus', 'b1.minus')]).live);
    short.settle();
    assert.equal(short.env.state, 'short', 'a wire across the battery is a short circuit');
    assert.equal(short.world.get('w1').env.state, 'short', 'the wire says short');
    const shortTwo = new m.Program(circuit([{ id: 'b1', kind: 'bateria', x: 60, y: 120 }, { id: 'r1', kind: 'opornik', x: 200, y: 120 },
      w('w1', 'b1.plus', 'r1.a'), w('w2', 'r1.b', 'b1.minus'), w('w3', 'r1.a', 'r1.b')]).live);
    shortTwo.settle();
    assert.equal(shortTwo.env.state, 'short', 'the scene says short');
    assert.ok(shortTwo.world.scene.issues.some((i) => i.kind === 'short'));
    const open = new m.Program(circuit([{ id: 'b1', kind: 'bateria', x: 60, y: 120 }, { id: 's1', kind: 'wylacznik', x: 200, y: 60, on: 0 },
      { id: 'r1', kind: 'opornik', x: 200, y: 180 }, w('w1', 'b1.plus', 's1.a'), w('w2', 's1.b', 'r1.a'), w('w3', 'r1.b', 'b1.minus')]).live);
    open.settle();
    assert.equal(m.visual.num(env(open, 'r1').through), 0, 'open switch: no current');
    open.workshop.editProp(open.world.get('s1'), 'on', 1);
    open.settle();
    near(m.visual.num(env(open, 'r1').through), 3, 1e-6, 'closed: 6 V / 2 Ω');
    ok('states: a short circuit and an open switch are reported as states (env.state, issues), switching recomputes');
  }

  /* -- 3. connections by hand ---------------------------------------------------------------------------------------- */
  {
    const p = new m.Program(circuit(SERIES.filter((t) => t.id !== 'w4')).live);
    const world = p.world;
    const scene = world.scene;
    p.settle();
    assert.equal(m.visual.num(env(p, 'a1').reading), 0, 'open circuit');
    assert.deepEqual(scene.drawKinds(), ['przewod']);
    assert.equal(scene.cannotConnect('przewod', 'a1.b', 'a1.a', 'hand'), 'samePort');
    assert.equal(scene.cannotConnect('przewod', 'a1.b', 'b1.zz', 'hand'), 'unknownPort');
    const done = p.workshop.connect('przewod', 'a1.b', 'b1.minus');
    assert.ok(done, 'connected');
    p.settle();
    near(m.visual.num(env(p, 'a1').reading), 6 / 6.01, 1e-9, 'closed by hand');
    assert.equal(scene.cannotConnect('przewod', 'a1.b', 'b1.minus', 'hand'), 'twice');
    assert.equal(p.env.edits, 1);
    p.workshop.undo();
    p.settle();
    assert.equal(m.visual.num(env(p, 'a1').reading), 0, 'undo takes the wire back');
    p.workshop.redo();
    p.settle();
    near(m.visual.num(env(p, 'a1').reading), 6 / 6.01, 1e-9, 'redo');
    /* full port: max 1 */
    const one = new m.Program(m.drawingOf({ size: [200, 100], elements: [{ type: 'world' }], world: {
      kinds: [{ name: 'wezel', ports: [{ name: 'p', sort: 's', max: 1 }], can: { connect: true } }, { name: 'l', link: { sort: 'arrow', pairs: [['s', 's']] }, can: { connect: true } },
        { name: 'q', port: 'other', can: { connect: true } }],
      things: [{ id: 'a', kind: 'wezel' }, { id: 'b', kind: 'wezel' }, { id: 'c', kind: 'wezel' }, { id: 'd', kind: 'q' }]
    } }).live);
    assert.ok(one.workshop.connect('l', 'a.p', 'b.p'));
    assert.equal(one.world.scene.cannotConnect('l', 'a.p', 'c.p', 'hand'), 'full');
    assert.equal(one.world.scene.cannotConnect('l', 'c.p', 'd', 'hand'), 'pair', 'sorts must pair');
    /* a locked element takes no connection by hand; allow.connect false: none at all */
    const locked = new m.Program(m.drawingOf({ size: [200, 100], elements: [{ type: 'world' }], world: {
      kinds: [{ name: 'wezel', can: { connect: true } }, { name: 'l', link: { sort: 'relation' }, can: { connect: true, remove: true } }],
      things: [{ id: 'a', kind: 'wezel', lock: true }, { id: 'b', kind: 'wezel' }, { id: 'c', kind: 'wezel' }]
    } }).live);
    assert.equal(locked.world.scene.cannotConnect('l', 'a', 'b', 'hand'), 'locked');
    assert.equal(locked.world.scene.cannotConnect('l', 'c', 'b', 'hand'), null, 'an element without ports is one port');
    const closed = new m.Program(m.drawingOf({ size: [200, 100], elements: [{ type: 'world' }], world: {
      kinds: [{ name: 'wezel', can: { connect: true } }, { name: 'l', link: { sort: 'relation' }, can: { connect: true } }],
      things: [{ id: 'b', kind: 'wezel' }, { id: 'c', kind: 'wezel' }], allow: { connect: false }
    } }).live);
    assert.deepEqual(closed.world.scene.drawKinds(), []);
    assert.equal(closed.workshop.connect('l', 'b', 'c'), false);
    /* removing an element takes its connections */
    const rm = new m.Program(circuit(SERIES).live);
    assert.ok(rm.workshop.removeThing(rm.world.get('r2')));
    assert.ok(!rm.world.get('w2') && !rm.world.get('w3'), 'connections at R2 went with it');
    /* replay a learner's circuit (a Cogita answer): wires drawn by hand count as moves; a wire between unknown ports is ignored */
    const start = circuit(SERIES.filter((t) => t.id !== 'w4')).live;
    const learner = new m.Program(start);
    learner.workshop.connect('przewod', 'a1.b', 'b1.minus');
    const shot = learner.worldSnapshot();
    assert.ok(shot.things.some((t) => t.ends && t.ends[0] === 'a1.b'), 'the snapshot keeps the ends');
    const read = m.readShot(JSON.parse(JSON.stringify(shot)));
    const replayed = new m.Program(start, { replay: read });
    replayed.settle();
    near(m.visual.num(replayed.world.get('a1').env.reading), 6 / 6.01, 1e-9, 'replayed circuit is closed');
    assert.equal(replayed.env.edits, 1);
    ok('connections by hand: pairs, full ports, twice, locked, allow.connect; removal takes connections; undo/redo; snapshot and replay');
  }

  /* -- 4. the rule kernel ----------------------------------------------------------------------------------------------- */
  {
    const d = m.drawingOf({ size: [360, 300], elements: [{ type: 'world' }], world: {
      kinds: [{ name: 'fakt', port: 'fakt', can: { connect: false } }, { name: 'wynika', link: { sort: 'relation' } }],
      things: [{ id: 'smierc', kind: 'fakt', text: 'Śmierć', data: { date: '0030-03-25' } }],
      space: { kind: 'flow', direction: 'down' },
      kernel: { type: 'rules', transforms: [
        { id: 'poczecie', from: ['smierc'], make: [{ id: 'poczecie', props: { kind: 'fakt', text: 'Poczęcie' }, dates: { date: { of: 'smierc.date' } } }] },
        { id: 'narodzenie', from: ['poczecie'], make: [{ id: 'narodzenie', props: { kind: 'fakt', text: 'Narodzenie' }, dates: { date: { of: 'poczecie.date', months: 9 } } }] }
      ] },
      steps: [{ focus: 'smierc' }, { focus: 'poczecie' }, { focus: 'narodzenie' }]
    }, rules: [{ when: "narodzenie.date == '0029-12-25' || narodzenie.date == '0030-12-25'", goal: true }] });
    const p = new m.Program(d.live);
    p.settle();
    const born = p.world.get('narodzenie');
    assert.ok(born, 'the kernel made the element');
    assert.equal(born.env.date, '0030-12-25', 'date plus nine months across the year');
    assert.equal(p.world.scene.textOf(born), 'Narodzenie');
    assert.equal(p.runToEnd(), true, 'a goal reads the derived date');
    /* across a year boundary: 0030-04-06 + 9 months = 0031-01-06 */
    const e = new m.Program(m.drawingOf({ size: [360, 300], elements: [{ type: 'world' }], world: {
      kinds: [{ name: 'fakt', port: 'fakt' }],
      things: [{ id: 'poczecie', kind: 'fakt', text: 'Poczęcie', data: { date: '0030-04-06' } }],
      kernel: { type: 'rules', transforms: [{ id: 'n', from: ['poczecie'], make: [{ id: 'narodzenie', props: { kind: 'fakt' }, dates: { date: { of: 'poczecie.date', months: 9 } } }] }] }
    } }).live);
    e.settle();
    assert.equal(e.world.get('narodzenie')?.env.date, '0031-01-06', 'nine months across the year boundary');
    /* a transformation that consumes: A and B make C, both go */
    const r = new m.Program(m.drawingOf({ size: [300, 200], elements: [{ type: 'world' }], world: {
      kinds: [{ name: 'jon', props: [{ name: 'q', value: 1 }], port: 'x' }, { name: 'sol', port: 'x' }],
      things: [{ id: 'ag', kind: 'jon', q: 1 }, { id: 'cl', kind: 'jon', q: -1 }],
      kernel: { type: 'rules', transforms: [{ id: 'osad', from: ['ag', 'cl'], consume: true, make: [{ id: 'agcl', props: { kind: 'sol' } }] }] }
    } }).live);
    r.settle();
    assert.ok(r.world.get('agcl') && !r.world.get('ag') && !r.world.get('cl'), 'made and removed');
    ok('rule kernel: derivation makes elements with dates (+9 months across a year), goals read them; a transformation removes');
  }

  /* -- 5. layout, order ------------------------------------------------------------------------------------------------- */
  {
    const stations = ['a', 'b', 'c', 'd', 'e'];
    const d = m.drawingOf({ size: [330, 330], elements: [{ type: 'world' }], world: {
      kinds: [{ name: 'stacja', port: 'st', can: { drag: true } }, { name: 'dalej', link: { sort: 'arrow' } }],
      things: [...stations.map((id) => ({ id, kind: 'stacja', text: id.toUpperCase() })), ...stations.map((id, i) => ({ id: `e${i}`, kind: 'dalej', a: id, b: stations[(i + 1) % 5] }))],
      space: { kind: 'ring' }
    } });
    const p = new m.Program(d.live);
    const scene = p.world.scene;
    scene.frame({ x: 0, y: 0, w: 330, h: 330 }, 1);
    const pos = stations.map((id) => [m.visual.num(p.world.get(id).env.x), m.visual.num(p.world.get(id).env.y)]);
    const cx = pos.reduce((s, q) => s + q[0], 0) / 5;
    const cy = pos.reduce((s, q) => s + q[1], 0) / 5;
    const radii = pos.map((q) => Math.hypot(q[0] - cx, q[1] - cy));
    assert.ok(Math.max(...radii) - Math.min(...radii) < 1, `stations on a circle: ${radii}`);
    assert.ok(scene.ordered());
    const e0 = p.world.get('e0').env;
    assert.ok(Number.isFinite(m.visual.num(e0.x2)) && (m.visual.num(e0.x) !== m.visual.num(e0.x2) || m.visual.num(e0.y) !== m.visual.num(e0.y2)), 'arrow ends placed');
    /* the learner drags C onto A's place: C becomes first */
    const c = p.world.get('c');
    p.workshop.gestureStart();
    p.workshop.dragThing(c, pos[0][0], pos[0][1]);
    p.workshop.drop(c);
    assert.deepEqual(m.task.sceneState(p).order, ['c', 'a', 'b', 'd', 'e']);
    near(m.visual.num(c.env.x), pos[0][0], 1, 'C stands where A stood');
    assert.deepEqual(p.worldSnapshot().things.filter((t) => !t.ends).map((t) => t.id), ['c', 'a', 'b', 'd', 'e'], 'order in the snapshot');
    /* stable: the same input gives the same places */
    const q = new m.Program(d.live);
    q.world.scene.frame({ x: 0, y: 0, w: 330, h: 330 }, 1);
    assert.deepEqual(stations.map((id) => m.visual.num(q.world.get(id).env.x)), pos.map((x) => x[0]));
    ok('layout: a ring places its stations; dragging reorders (snapshot keeps the order); the same input lays out the same');
  }

  /* -- 6. visual language ----------------------------------------------------------------------------------------------- */
  {
    const v = m.visual;
    const f0 = v.flowLook(0, 1, false);
    assert.equal(f0.mode, 'still');
    const f1 = v.flowLook(1, 1, false);
    const f2 = v.flowLook(2, 1, false);
    const fn = v.flowLook(-2, 1, false);
    assert.equal(f1.mode, 'dots');
    assert.ok(f2.speed > f1.speed && Math.abs(f2.speed - 2 * f1.speed) < 1e-9, 'speed ∝ strength');
    assert.equal(fn.dir, -1);
    assert.equal(f2.dir, 1);
    const r1 = v.flowLook(2, 1, true);
    assert.equal(r1.mode, 'arrows', 'reduced motion: arrows');
    assert.equal(r1.dir, 1);
    assert.equal(v.flowLook(0, 1, true).mode, 'still');
    assert.equal(v.flowLook(-1, 1, true).dir, -1);
    assert.ok(v.colorOf(0, 0, 10, 'sequential').includes('color-mix'));
    assert.notEqual(v.colorOf(-5, -5, 5, 'diverging'), v.colorOf(5, -5, 5, 'diverging'));
    near(v.widthOf(5, 0, 10, 2, 6), 4, 1e-9, 'width by value');
    assert.equal(v.numberText(1.234, 2, 'A'), '1,23\u00a0A');
    near(v.minFont(360), 12, 0.6, 'text at 330 px: ≥ 11 px');
    assert.ok(v.minFont(330) * (330 / 330) >= 11);
    /* camera: a focus box fits inside the drawing, keeps its aspect, centres the element */
    const box = m.camera.focusBox([{ x: 200, y: 50, w: 40, h: 20 }], { x: 0, y: 0, w: 360, h: 240 }, 3);
    near(box.w / box.h, 360 / 240, 1e-6, 'aspect');
    near(box.w, 120, 1e-6, 'zoom 3');
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= 360 + 1e-9 && box.y + box.h <= 240 + 1e-9, 'inside');
    const mid = m.camera.lerpBox({ x: 0, y: 0, w: 360, h: 240 }, box, 0.5);
    assert.ok(mid.w < 360 && mid.w > box.w);
    near(m.camera.ease(0), 0, 1e-12, 'ease 0'); near(m.camera.ease(1), 1, 1e-12, 'ease 1');
    ok('visual language: dots ∝ strength with sign and still at 0, arrows with reduced motion, colour/width/number, text ≥ 11 px at 330 px; camera boxes');
  }

  /* -- 7. task state ----------------------------------------------------------------------------------------------------- */
  {
    const p = new m.Program(circuit(SERIES, { world: { callouts: [{ id: 'k1', to: 'r2', at: [240, 20], blank: true }], cards: [{ id: 'c1', text: 'R₂' }, { id: 'c2', text: 'R₁' }] } }).live);
    p.settle();
    const s = p.world.scene;
    s.tapped = 'r2';
    assert.ok(m.task.placeCard(p, 'c1', 'k1'));
    assert.ok(!m.task.placeCard(p, 'c9', 'k1'), 'unknown card');
    const st = m.task.sceneState(p);
    assert.equal(st.tapped, 'r2');
    assert.deepEqual(st.cards, { k1: 'c1' });
    assert.equal(st.edges.length, 4);
    assert.deepEqual(st.edges.find((e) => e.id === 'w1'), { id: 'w1', kind: 'przewod', sort: 'wire', a: 'b1.plus', b: 'r1.a', sign: 0 });
    near(st.values.a1.reading, 6 / 6.01, 1e-9, 'kernel values');
    assert.deepEqual(st.issues, []);
    assert.ok(m.task.sameEdges(st.edges, [...st.edges].reverse()), 'edge sets compare without order');
    const other = new m.Program(circuit(SERIES.filter((t) => t.id !== 'w4')).live);
    const diff = m.task.diffShots(p.worldSnapshot(), other.worldSnapshot());
    assert.deepEqual(diff, ['w4']);
    ok('task state: tapped part, cards on callouts, edges with signs, kernel values, issues; edge sets and differences');
  }

  /* -- 8. steps: shown, callouts, the camera between two steps, the sides of a comparison ------------------------------ */
  {
    const d = circuit(SERIES, { world: {
      callouts: [{ id: 'c1', to: 'r1', text: 'R1' }, { id: 'c2', to: 'r2', text: 'R2' }],
      steps: [
        { say: 'all' },
        { show: ['b1', 'r1', 'a1'], highlight: ['r1'], focus: 'r1', zoom: 2 },
        { hide: ['c1'], focus: ['r1', 'r2'], compare: { a: { label: 'A', set: { 'r1.R': 2 } }, b: { label: 'B', set: { 'r1.R': 10 } } } }
      ]
    } });
    const p = new m.Program(d.live);
    p.settle();
    const sc = p.world.scene;
    const [s0, s1, s2] = sc.spec.steps;
    assert.equal(m.steps.shownIn(sc, s0, 'r2'), true);
    assert.equal(m.steps.shownIn(sc, s1, 'r2'), false, 'not in show');
    assert.equal(m.steps.shownIn(sc, s1, 'r1'), true);
    const between = SERIES.find((t) => t.a !== undefined && ['b1', 'r1', 'a1'].includes(t.a.split('.')[0]) && ['b1', 'r1', 'a1'].includes(t.b.split('.')[0]));
    if (between !== undefined) assert.equal(m.steps.shownIn(sc, s1, between.id), true, 'a connection between shown elements is shown');
    assert.equal(m.steps.calloutIn(sc, s1, 'c2'), false, 'a callout of a hidden element is hidden');
    assert.equal(m.steps.calloutIn(sc, s2, 'c1'), false, 'hide names a callout');
    assert.equal(m.steps.calloutIn(sc, s2, 'c2'), true);
    const all = { x: 0, y: 0, w: 360, h: 240 };
    const boxOf = (id) => m.steps.thingBox(sc, id, (x, y) => [x, y], 1);
    const c0 = m.steps.cameraAt(sc.spec.steps, 0, all, boxOf);
    const c1 = m.steps.cameraAt(sc.spec.steps, 1, all, boxOf);
    const half = m.steps.cameraAt(sc.spec.steps, 0.5, all, boxOf);
    assert.deepEqual(c0, all, 'no focus: the whole drawing');
    near(c1.w, 180, 0.01, 'zoom 2 on one element');
    assert.ok(half.w < c0.w && half.w > c1.w, 'fluid between two steps (a presentation scrolls)');
    assert.deepEqual(m.steps.stepsAround(3, 1.25), { i: 1, j: 2, f: 0.25 });
    /* the sides of a comparison: the same drawing with other values, without steps */
    const side = m.steps.compareDrawing(d, s2.compare.b);
    assert.equal(side.live.world.things.find((t) => t.id === 'r1').props.R, 10);
    assert.equal(side.live.world.scene.steps.length, 0);
    const q = new m.Program(side.live);
    q.settle();
    near(q.world.get('r1').env.through, 6 / (10 + 4 + 0.01), 1e-6, 'the other side computes its own current');
    ok('steps: show/hide/callouts, the camera of a focus and between two steps, comparison sides compute');
  }

  /* -- 9. the example of documentation/scene-module-format.md: reads, the learner closes the circuit, the goal -------- */
  {
    const { readFile } = await import('node:fs/promises');
    const doc = await readFile(join(process.cwd(), '../documentation/scene-module-format.md'), 'utf8');
    const json = doc.split('```json')[1].split('```')[0];
    const d = m.drawingOf(JSON.parse(json));
    assert.ok(d?.live?.world?.scene, 'the example is a scene');
    const p = new m.Program(d.live);
    p.settle();
    assert.equal(p.runToEnd(), false, 'open at first');
    assert.equal(p.env.state, 'open');
    assert.equal(p.workshop.connect('przewod', 'lamp.b', 'bat.minus'), true, 'the learner draws the wire');
    p.settle();
    near(p.world.get('lamp').env.through, 1.5, 1e-9, 'U / R');
    assert.equal(p.env.state, '');
    assert.equal(p.runToEnd(), true, 'the goal is reached');
    ok('the documented example: reads, is open, the drawn wire closes it, the goal is reached');
  }

  console.log(`\napp-scene-check: ${passed} checks passed`);
} catch (error) {
  console.error(error);
  console.error(`\napp-scene-check: FAILED after ${passed} passed`);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
}
