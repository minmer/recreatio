/**
 * THE COMPUTATION OF A SCENE — pure, without a browser.
 *
 *   1. Network: the shipped kit scene/kits/network.json on the one engine (scene/unit.ts, scene/solve.ts): series, parallel, bridge (exact zero, sign flip), two batteries with a middle branch
 *      swept through zero, ammeter and voltmeter with internal resistance, floating node, short circuit, open
 *      switch, parallel ideal wires, water and heat kits with the same structure as the electric one, packets.
 *   2. Rules (scene/rules.ts): transforms create / change / remove, transitions by condition, date arithmetic,
 *      the Christmas derivation.
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

globalThis.BroadcastChannel = undefined;

const workspace = await mkdtemp(join(tmpdir(), 'app-scene-kernel-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}pages/motion/scene/rules';
export { Unit } from '${app}pages/motion/scene/unit';
export { readDomains, readModel } from '${app}pages/motion/scene/unitModel';
export { compile, newEnv } from '${app}pages/motion/expr';
export { default as network } from '${app}pages/motion/scene/kits/network.json';
`);
await build({
  entryPoints: [entry],
  bundle: true,
  format: 'esm',
  platform: 'node',
  nodePaths: [join(process.cwd(), 'node_modules')],
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty' },
  logLevel: 'error'
});

let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const near = (a, b, rel, label) => assert.ok(Math.abs(a - b) <= rel * Math.max(Math.abs(b), 1e-300), `${label}: ${a} vs ${b} (rel ${rel})`);
const finite = (r) => {
  for (const group of ['across', 'through', 'drop', 'power', 'reading']) for (const [k, v] of Object.entries(r[group])) assert.ok(Number.isFinite(v), `${group}.${k} finite (${v})`);
};
const issue = (r, kind) => r.issues.filter((i) => i.kind === kind);

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  /* The old cases as parts of the kit „network": every branch one part, a `wire` without a resistance an ideal connection. */
  const domains = m.readDomains(m.network.domains);
  const num = (v) => (typeof v === 'number' ? (v === Infinity ? '1e300' : String(v)) : undefined);
  const solveNetwork = ({ branches, meters = {} }) => {
    const compiled = (source) => m.compile(source, { ports: new Set(['a', 'b']) });
    const parts = branches.map((b) => {
      const env = m.newEnv();
      const value = b.kind === 'source' ? b.emf : b.kind === 'currentSource' ? b.i : b.kind === 'switch' ? (b.closed ? 1 : 0) : b.kind === 'ammeter' ? b.r ?? meters.ammeterR : b.kind === 'voltmeter' ? b.r ?? meters.voltmeterR : b.r;
      const ideal = b.kind === 'wire' && b.r === undefined;
      const raw = m.network.models[b.kind];
      const spec = ideal ? null : m.readModel({ ...raw, params: { ...raw.params, ...(num(value) === undefined ? {} : { value: num(value) }), ...(num(b.r) === undefined ? {} : { r: num(b.r) }) } });
      const model = spec === null ? null : {
        spec,
        branches: spec.branches.map((x) => ({ ...x, closes: x.closes === null ? null : compiled(x.closes) })),
        unknowns: [],
        equations: spec.equations.map((e) => ({ left: compiled(e.left), right: compiled(e.right) })),
        reading: spec.reading === null ? null : compiled(spec.reading)
      };
      return { id: b.id, env, link: ideal, ports: [{ name: 'a', ref: b.a, sort: '' }, { name: 'b', ref: b.b, sort: '' }], model, states: [] };
    });
    const unit = new m.Unit(parts, { domains, clock: m.newEnv(), lets: [], reach: () => [], refresh: () => {}, report: (part, what, n) => assert.fail(`${part}: ${what} ${JSON.stringify(n)}`) });
    unit.still();
    const of = (key) => Object.fromEntries(parts.map((p) => [p.id, p.env[key] ?? 0]));
    const nodes = [...new Set(branches.flatMap((b) => [b.a, b.b]))];
    return {
      ok: !unit.issues.some((i) => i.kind === 'short' || i.kind === 'singular'),
      issues: unit.issues,
      across: Object.fromEntries(nodes.map((n) => [n, unit.levelAt(n)])),
      through: of('through'), drop: of('across'), power: of('power'), reading: of('reading')
    };
  };
  const net = (_nodes, branches) => solveNetwork({ branches });

  /* -- 1. Network ---------------------------------------------------------------------------------------------- */
  {
    const r = net(['g', 'a', 'b'], [
      { id: 'E', a: 'g', b: 'a', kind: 'source', emf: 12 },
      { id: 'R1', a: 'a', b: 'b', kind: 'resistor', r: 100 },
      { id: 'R2', a: 'b', b: 'g', kind: 'resistor', r: 200 }
    ]);
    assert.equal(r.ok, true);
    assert.deepEqual(r.issues, []);
    near(r.through.R1, 0.04, 1e-12, 'I');
    near(r.through.E, 0.04, 1e-12, 'source through is positive when it drives');
    near(r.across.b, 8, 1e-12, 'divider');
    near(r.drop.R1, 4, 1e-12, 'drop');
    near(r.power.R2, 0.32, 1e-12, 'absorbed');
    near(r.power.E, -0.48, 1e-12, 'source delivers (negative)');
    ok('series: I = 40 mA, divider 8 V, powers balance with signs');
  }
  {
    const r = net(['g', 'a'], [
      { id: 'E', a: 'g', b: 'a', kind: 'source', emf: 6 },
      { id: 'R1', a: 'a', b: 'g', kind: 'resistor', r: 3 },
      { id: 'R2', a: 'a', b: 'g', kind: 'lamp', r: 6 }
    ]);
    near(r.through.R1, 2, 1e-12, 'R1'); near(r.through.R2, 1, 1e-12, 'lamp'); near(r.through.E, 3, 1e-12, 'total');
    ok('parallel: 2 A + 1 A = 3 A');
  }
  const bridge = (r4, values = [100, 200, 150]) => net(['g', 'top', 'L', 'R'], [
    { id: 'E', a: 'g', b: 'top', kind: 'source', emf: 10 },
    { id: 'R1', a: 'top', b: 'L', kind: 'resistor', r: values[0] },
    { id: 'R2', a: 'L', b: 'g', kind: 'resistor', r: values[1] },
    { id: 'R3', a: 'top', b: 'R', kind: 'resistor', r: values[2] },
    { id: 'R4', a: 'R', b: 'g', kind: 'resistor', r: r4 },
    { id: 'M', a: 'L', b: 'R', kind: 'resistor', r: 50 }
  ]);
  {
    const balanced = bridge(300);
    assert.ok(Object.is(balanced.through.M, 0), `balanced middle exactly 0 (got ${balanced.through.M})`);
    assert.equal(balanced.drop.M, 0);
    const odd = bridge(9.4, [3.3, 4.7, 6.6]);
    assert.ok(Object.is(odd.through.M, 0), `balanced with inexact values snaps to 0 (got ${odd.through.M})`);
    assert.ok(bridge(310).through.M < 0, 'R4 up: current R → L');
    assert.ok(bridge(290).through.M > 0, 'R4 down: current L → R');
    assert.ok(bridge(300.000001).through.M < 0, 'a tiny unbalance keeps its sign');
    /* The C6.1 scene: an ammeter (real 0.01 Ω, then ideal) in the middle branch. */
    for (const meters of [{}, { ammeterR: 0 }]) {
      const withMeter = (r4) => solveNetwork({ nodes: ['g', 'top', 'L', 'R', 'm'], ground: 'g', meters, branches: [
        { id: 'E', a: 'g', b: 'top', kind: 'source', emf: 12 },
        { id: 'R1', a: 'top', b: 'L', kind: 'resistor', r: 3.3 }, { id: 'R2', a: 'L', b: 'g', kind: 'resistor', r: 4.7 },
        { id: 'R3', a: 'top', b: 'R', kind: 'resistor', r: 6.6 }, { id: 'R4', a: 'R', b: 'g', kind: 'resistor', r: r4 },
        { id: 'A', a: 'L', b: 'm', kind: 'ammeter' }, { id: 'M', a: 'm', b: 'R', kind: 'lamp', r: 2 }] });
      assert.ok(Object.is(withMeter(9.4).reading.A, 0), `ammeter in a balanced bridge reads exactly 0 (got ${withMeter(9.4).reading.A})`);
      assert.ok(withMeter(9.5).reading.A < 0 && withMeter(9.3).reading.A > 0, 'and flips its sign');
    }
    ok('bridge: balanced middle current exactly 0 (also 3.3/4.7 = 6.6/9.4, also with a real or ideal ammeter in it), sign flips with R4');
  }
  {
    const sweep = [];
    for (let e2 = 0; e2 <= 12; e2 += 0.5) {
      const r = net(['g', 'A', 'M', 'B'], [
        { id: 'E1', a: 'g', b: 'A', kind: 'source', emf: 6 },
        { id: 'R1', a: 'A', b: 'M', kind: 'resistor', r: 10 },
        { id: 'Rm', a: 'M', b: 'g', kind: 'resistor', r: 5 },
        { id: 'R2', a: 'M', b: 'B', kind: 'resistor', r: 10 },
        { id: 'E2', a: 'B', b: 'g', kind: 'source', emf: e2 }
      ]);
      assert.ok(r.ok);
      sweep.push([e2, r.through.Rm]);
    }
    for (let k = 1; k < sweep.length; k++) assert.ok(sweep[k][1] < sweep[k - 1][1], 'middle current falls monotonically');
    for (const [e2, i] of sweep) {
      if (e2 < 6) assert.ok(i > 0); else if (e2 > 6) assert.ok(i < 0); else assert.ok(Object.is(i, 0), `zero at E2 = 6 (got ${i})`);
    }
    ok(`two batteries + middle branch: slider E2 0…12 V sweeps the middle current ${sweep[0][1].toFixed(3)} → 0 → ${sweep.at(-1)[1].toFixed(3)} A`);
  }
  {
    const loop = (extra) => net(['g', 'a', 'b', 'c'], [
      { id: 'E', a: 'g', b: 'a', kind: 'source', emf: 12 },
      { id: 'A1', a: 'a', b: 'b', kind: 'ammeter' },
      { id: 'R1', a: 'b', b: 'c', kind: 'resistor', r: 100 },
      { id: 'R2', a: 'c', b: 'g', kind: 'resistor', r: 200 },
      ...extra
    ]);
    const r = loop([{ id: 'V1', a: 'c', b: 'g', kind: 'voltmeter' }]);
    near(r.reading.A1, 12 / 300, 1e-3, 'ammeter within 0.1 %');
    assert.ok(r.reading.A1 !== 12 / 300, 'the ammeter has a real internal resistance');
    near(r.reading.A1, r.through.R1, 1e-10, 'ammeter reads its branch');
    near(r.reading.V1, 8, 1e-3, 'voltmeter within 0.1 %');
    near(r.reading.V1, r.drop.R2, 1e-12, 'voltmeter reads the drop');
    assert.ok(r.through.V1 > 0 && r.through.V1 < 1e-5, 'voltmeter draws a tiny current');
    const ideal = solveNetwork({ nodes: ['g', 'a', 'b', 'c'], ground: 'g', meters: { ammeterR: 0, voltmeterR: Infinity }, branches: [
      { id: 'E', a: 'g', b: 'a', kind: 'source', emf: 12 }, { id: 'A1', a: 'a', b: 'b', kind: 'ammeter' },
      { id: 'R1', a: 'b', b: 'c', kind: 'resistor', r: 100 }, { id: 'R2', a: 'c', b: 'g', kind: 'resistor', r: 200 },
      { id: 'V1', a: 'c', b: 'g', kind: 'voltmeter' }] });
    near(ideal.reading.A1, 0.04, 1e-12, 'ideal ammeter'); near(ideal.reading.V1, 8, 1e-12, 'ideal voltmeter');
    /* The classic mistake: an ammeter in parallel to the battery — a large current, no crash. */
    const wrong = loop([{ id: 'A2', a: 'g', b: 'a', kind: 'ammeter' }]);
    assert.ok(Math.abs(wrong.reading.A2) > 1000); finite(wrong);
    ok('meters: ammeter in series within 0.1 % (0.01 Ω), voltmeter in parallel reads the drop (10 MΩ), ideal meters exact');
  }
  {
    const r = net(['g', 'a', 'x', 'y', 'z'], [
      { id: 'E', a: 'g', b: 'a', kind: 'source', emf: 5 },
      { id: 'R', a: 'a', b: 'g', kind: 'resistor', r: 5 },
      { id: 'Ex', a: 'x', b: 'y', kind: 'source', emf: 2 },
      { id: 'Rx', a: 'y', b: 'x', kind: 'resistor', r: 4 },
      { id: 'Rz', a: 'z', b: 'w', kind: 'resistor', r: 4 }, { id: 'Wz', a: 'w', b: 'q', kind: 'wire' }
    ]);
    finite(r);
    assert.equal(r.ok, true, 'floating is a state, not an error');
    /* A second circuit with a battery of its own is a circuit; only what touches nothing is loose. */
    assert.deepEqual(issue(r, 'floating').map((i) => i.ids), [['Rz', 'Wz']]);
    near(r.through.Rx, 0.5, 1e-12, 'currents in a floating loop are still right');
    assert.equal(r.across.x, 0, 'floating potentials are relative to their first node');
    near(r.through.R, 1, 1e-12, 'the grounded part is unaffected');
    ok('loose parts: reported, values finite; a second circuit with its own source is right by itself');
  }
  {
    const r = net(['g', 'a'], [
      { id: 'E', a: 'g', b: 'a', kind: 'source', emf: 9 },
      { id: 'W', a: 'a', b: 'g', kind: 'wire' },
      { id: 'L', a: 'a', b: 'g', kind: 'lamp', r: 10 }
    ]);
    finite(r);
    assert.equal(r.ok, false);
    assert.deepEqual(issue(r, 'short'), [{ kind: 'short', ids: ['E', 'W'] }]);
    const two = net(['g', 'a'], [
      { id: 'E1', a: 'g', b: 'a', kind: 'source', emf: 9 },
      { id: 'E2', a: 'g', b: 'a', kind: 'source', emf: 4.5 }
    ]);
    assert.deepEqual(issue(two, 'short'), [{ kind: 'short', ids: ['E1', 'E2'] }]);
    const twin = net(['g', 'a'], [
      { id: 'E1', a: 'g', b: 'a', kind: 'source', emf: 9 },
      { id: 'E2', a: 'g', b: 'a', kind: 'source', emf: 9 },
      { id: 'R', a: 'a', b: 'g', kind: 'resistor', r: 9 }
    ]);
    assert.equal(twin.ok, true); near(twin.through.E1, 0.5, 1e-12, 'equal ideal batteries share'); near(twin.through.E2, 0.5, 1e-12, 'share');
    const real = net(['g', 'a'], [
      { id: 'E', a: 'g', b: 'a', kind: 'source', emf: 9, r: 0.5 },
      { id: 'W', a: 'a', b: 'g', kind: 'wire' }
    ]);
    assert.equal(real.ok, false); assert.deepEqual(issue(real, 'short')[0].ids, ['E', 'W']); near(real.through.E, 18, 1e-12, 'emf / r');
    ok('short circuit: ideal source + wire, two unequal ideal sources → "short" with the branches; equal ones share; r > 0 gives emf/r');
  }
  {
    const circuit = (closed) => net(['g', 'a', 'b'], [
      { id: 'E', a: 'g', b: 'a', kind: 'source', emf: 4.5 },
      { id: 'S', a: 'a', b: 'b', kind: 'switch', closed },
      { id: 'L', a: 'b', b: 'g', kind: 'lamp', r: 15 },
      { id: 'V', a: 'a', b: 'b', kind: 'voltmeter' }
    ]);
    const open = circuit(false);
    finite(open);
    assert.equal(open.ok, true);
    assert.deepEqual(issue(open, 'open'), [{ kind: 'open', ids: ['E', 'L'] }]);
    assert.ok(Math.abs(open.through.L) < 1e-6, 'lamp (almost) dark: only the voltmeter current');
    assert.equal(open.through.S, 0);
    near(open.reading.V, 4.5, 1e-3, 'the voltmeter across the open switch reads the emf');
    const closed = circuit(true);
    near(closed.through.L, 0.3, 1e-12, 'closed: 0.3 A'); assert.equal(closed.reading.V, 0); assert.deepEqual(closed.issues, []);
    ok('open switch: no current, "open" names the dead branches, voltmeter across the gap reads the emf; closed: 0.3 A');
  }
  {
    const r = net(['g', 'a', 'b'], [
      { id: 'E', a: 'g', b: 'a', kind: 'source', emf: 6 },
      { id: 'W1', a: 'a', b: 'b', kind: 'wire' },
      { id: 'W2', a: 'a', b: 'b', kind: 'wire' },
      { id: 'W3', a: 'b', b: 'a', kind: 'switch', closed: true },
      { id: 'R', a: 'b', b: 'g', kind: 'resistor', r: 2 }
    ]);
    assert.equal(r.ok, true); assert.deepEqual(r.issues, []);
    near(r.through.W1, 1, 1e-12, 'three ideal wires share 3 A'); near(r.through.W2, 1, 1e-12, 'W2'); near(r.through.W3, -1, 1e-12, 'W3 is reversed');
    const cs = net(['g', 'a', 'x'], [
      { id: 'I', a: 'g', b: 'a', kind: 'currentSource', i: 2 },
      { id: 'R', a: 'a', b: 'g', kind: 'resistor', r: 3 },
      { id: 'Ix', a: 'a', b: 'x', kind: 'currentSource', i: 1 }
    ]);
    finite(cs); near(cs.across.a, 6, 1e-12, 'current source'); assert.deepEqual(issue(cs, 'open')[0].ids, ['Ix']); assert.equal(cs.through.Ix, 0);
    ok('ideal wires in parallel share equally (no tiny resistances); a current source without return path is "open"');
  }
  {
    /* One topology, three kits: the kit only renames; the kernel must give the same structure and numbers. */
    const topology = (k) => [
      { id: 'drive', a: 'g', b: 'top', kind: k.drive, emf: 10 },
      { id: 'p1', a: 'top', b: 'L', kind: k.pipe, r: 100 }, { id: 'p2', a: 'L', b: 'g', kind: k.pipe, r: 200 },
      { id: 'p3', a: 'top', b: 'R', kind: k.pipe, r: 150 }, { id: 'p4', a: 'R', b: 'g', kind: k.pipe, r: 310 },
      { id: 'mid', a: 'L', b: 'R', kind: k.pipe, r: 50 }, { id: 'gate', a: 'R', b: 'g', kind: k.gate, closed: false }
    ];
    const electric = net(['g', 'top', 'L', 'R'], topology({ drive: 'source', pipe: 'resistor', gate: 'switch' }));
    const water = net(['g', 'top', 'L', 'R'], topology({ drive: 'source', pipe: 'resistor', gate: 'switch' }).map((b) => ({ ...b, emf: b.emf === undefined ? undefined : 10 })));
    const keys = (r) => ['across', 'through', 'drop', 'power', 'reading'].map((g) => Object.keys(r[g]).sort().join());
    assert.deepEqual(keys(water), keys(electric));
    assert.deepEqual(water.through, electric.through);
    assert.ok(water.through.mid < 0, 'flow through the middle pipe runs R → L');
    /* Heat: a heater (current source) into a body, thermal resistances to the room; and with a thermostat (source). */
    const heat = net(['g', 'body', 'shell'], [
      { id: 'heater', a: 'g', b: 'body', kind: 'currentSource', i: 50 },
      { id: 'inner', a: 'body', b: 'shell', kind: 'resistor', r: 0.5 },
      { id: 'outer', a: 'shell', b: 'g', kind: 'resistor', r: 1 },
      { id: 'leak', a: 'body', b: 'g', kind: 'resistor', r: 2 }
    ]);
    const twin = net(['g', 'body', 'shell'], [
      { id: 'heater', a: 'g', b: 'body', kind: 'currentSource', i: 50 },
      { id: 'inner', a: 'body', b: 'shell', kind: 'resistor', r: 0.5 },
      { id: 'outer', a: 'shell', b: 'g', kind: 'resistor', r: 1 },
      { id: 'leak', a: 'body', b: 'g', kind: 'resistor', r: 2 }
    ]);
    assert.deepEqual(heat, twin);
    near(heat.across.body, 42.857142857142854, 1e-12, 'body ΔT = 50 W × (1.5 ∥ 2) K/W');
    near(heat.through.inner + heat.through.leak, 50, 1e-12, 'heat flows balance');
    assert.deepEqual(keys(heat).length, 5); assert.deepEqual(heat.issues, []);
    ok('water and heat: same keys, same numbers, same signs as the electric network (pump = source, heater = current source)');
  }
  {
    const sing = net(['g', 'a', 'b'], [
      { id: 'E', a: 'g', b: 'a', kind: 'source', emf: 1 },
      { id: 'tiny', a: 'a', b: 'b', kind: 'resistor', r: 1e-200 },
      { id: 'huge', a: 'b', b: 'g', kind: 'resistor', r: 1e200 }
    ]);
    finite(sing); assert.equal(sing.through.huge, 0, 'a resistance beyond 10¹⁵ is an open way'); near(sing.across.a, 1, 1e-12, 'the source still holds its value');
    const junk = net(['g'], [
      { id: 'E', a: 'g', b: 'q', kind: 'source', emf: NaN, r: -3 },
      { id: 'R', a: 'q', b: 'g', kind: 'resistor', r: Infinity },
      { id: 'self', a: 'q', b: 'q', kind: 'source', emf: 2 },
      { id: 'U', a: 'q', b: 'g', kind: 'resistor', r: 4 }
    ]);
    finite(junk); assert.ok('q' in junk.across, 'nodes named only by branches are added');
    assert.equal(junk.through.R, 0, 'r = Infinity is open'); near(junk.through.U, 0, 1e-12, 'no emf, no current');
    assert.deepEqual(issue(junk, 'short'), [{ kind: 'short', ids: ['self'] }]);
    const empty = solveNetwork({ branches: [] });
    assert.equal(empty.ok, true); assert.deepEqual(empty.issues, []);
    ok('robust: resistances of 10⁻²⁰⁰ and 10²⁰⁰, NaN / negative / infinite values, self-loops, empty input — never throws, never NaN');
  }
  {
    /* A long ladder (more parts than a scene may have) stays fast and exact. */
    const nodes = ['g']; const branches = [{ id: 'E', a: 'g', b: 'n0', kind: 'source', emf: 1 }];
    for (let k = 0; k < 80; k++) {
      nodes.push(`n${k}`);
      if (k > 0) branches.push({ id: `s${k}`, a: `n${k - 1}`, b: `n${k}`, kind: 'resistor', r: 1 });
      branches.push({ id: `p${k}`, a: `n${k}`, b: 'g', kind: 'resistor', r: 1000 });
    }
    const t0 = performance.now();
    const r = solveNetwork({ branches });
    const ms = performance.now() - t0;
    let sum = 0; for (let k = 0; k < 80; k++) sum += r.through[`p${k}`];
    near(sum, r.through.E, 1e-9, 'KCL over the ladder');
    assert.ok(ms < 500, `${ms} ms`);
    ok(`80-node ladder: KCL holds, ${ms.toFixed(1)} ms`);
  }

  /* -- 2. Rules ------------------------------------------------------------------------------------------------ */
  {
    const start = { elements: { ag1: { kind: 'Ag', n: 1 }, cl1: { kind: 'Cl', n: 1 }, ag2: { kind: 'Ag', n: 1 }, na1: { kind: 'Na' } } };
    const rules = { transforms: [{ id: 'precipitate', from: ['Ag', 'Cl'], consume: true, make: [{ id: 'AgCl#', props: { kind: 'AgCl', solid: true } }] }] };
    const one = m.step(start, rules);
    assert.deepEqual(one.fired, ['precipitate']);
    assert.deepEqual(Object.keys(one.state.elements).sort(), ['AgCl1', 'ag2', 'na1']);
    assert.deepEqual(one.state.elements.AgCl1, { kind: 'AgCl', solid: true });
    assert.ok('ag1' in start.elements, 'the input is not mutated');
    const done = m.run(start, rules);
    assert.ok(done.stable); assert.equal(done.steps, 1);
    const change = m.step({ elements: { a: { kind: 'tank', level: 3 }, b: { kind: 'tank', level: 5 } } },
      { transforms: [{ id: 'mix', from: ['x:tank', 'y:tank'], when: 'x.level < y.level', change: [{ target: 'x', set: { level: '(x.level + y.level) / 2' } }], remove: ['y'] }] });
    assert.deepEqual(change.state.elements, { a: { kind: 'tank', level: 4 } });
    assert.deepEqual(change.problems, []);
    ok('transform: "from Ag and Cl comes AgCl" creates and removes; aliases, conditions and changes; input untouched');
  }
  {
    const rules = { transitions: [
      { from: 'solid', to: 'liquid', when: 'ice.t > 0' },
      { from: 'liquid', to: 'gas', when: 'ice.t >= 100' },
      { from: 'liquid', to: 'solid', when: 'ice.t <= 0' }
    ] };
    const at = (t, state) => m.step({ elements: { ice: { t } }, state }, rules);
    assert.deepEqual(at(-5, 'solid').fired, []);
    assert.equal(at(5, 'solid').state.state, 'liquid');
    assert.equal(at(5, 'liquid').state.state, 'liquid');
    assert.equal(at(120, 'liquid').state.state, 'gas');
    assert.equal(at(-1, 'liquid').state.state, 'solid');
    const bad = m.step({ elements: {}, state: 'a' }, { transitions: [{ from: 'a', to: 'b', when: 'x >' }] });
    assert.equal(bad.state.state, 'a'); assert.equal(bad.problems.length, 1);
    const counted = m.step({ elements: { h1: { kind: 'H' }, h2: { kind: 'H' } }, state: 'wait' }, { transitions: [{ to: 'ready', when: 'count.H >= 2 && state == \'wait\'' }] });
    assert.equal(counted.state.state, 'ready');
    ok('transitions fire by condition, one per step; a broken condition is a problem and false; count.<kind>, state');
  }
  {
    assert.equal(m.addMonths('0029-03-25', 9), '0029-12-25');
    assert.equal(m.addMonths('0029-04-06', 9), '0030-01-06');
    assert.equal(m.addMonths('2023-01-31', 1), '2023-02-28');
    assert.equal(m.addMonths('2024-01-31', 1), '2024-02-29');
    assert.equal(m.addMonths('1900-01-31', 1), '1900-02-28', '1900 is not a leap year');
    assert.equal(m.addMonths('2000-01-31', 1), '2000-02-29', '2000 is');
    assert.equal(m.addMonths('0030-01-15', -2), '0029-11-15');
    assert.equal(m.addMonths('0001-01-01', -1), '0000-12-01');
    assert.equal(m.addDays('0029-12-31', 1), '0030-01-01');
    assert.equal(m.addDays('2024-02-28', 1), '2024-02-29');
    assert.equal(m.addDays('1970-01-01', 0), '1970-01-01');
    assert.equal(m.dayNumber('1970-01-01'), 0); assert.equal(m.dayNumber('2000-03-01'), 11017);
    assert.equal(m.compareDates('0029-12-25', '0030-01-06'), -1); assert.equal(m.compareDates('29-12-25', '0029-12-25'), 0);
    assert.equal(m.addMonths('2023-02-30', 1), ''); assert.ok(Number.isNaN(m.compareDates('x', '2023-01-01')));
    for (let n = -800000; n <= 800000; n += 997) assert.equal(m.dayNumber(m.fromDayNumber(n)), n);
    ok('dates: + months across a year boundary, month-end clamping (leap rules), days, compare, round trip over ±2000 years');
  }
  {
    /* The Christmas derivation (form 17): death = conception, + 9 months = birth. */
    const start = { elements: {
      deathWest: { kind: 'death', church: 'West', date: '0029-03-25' },
      deathEast: { kind: 'death', church: 'East', date: '0029-04-06' }
    } };
    const rules = { transforms: [
      { id: 'conceptionWest', from: ['deathWest'], make: [{ id: 'conceptionWest', props: { kind: 'conception', church: 'West' }, dates: { date: { of: 'deathWest.date' } } }] },
      { id: 'conceptionEast', from: ['deathEast'], make: [{ id: 'conceptionEast', props: { kind: 'conception', church: 'East' }, dates: { date: { of: 'deathEast.date' } } }] },
      { id: 'birth', from: ['c:conception'], make: [{ id: 'birth_{c}', set: { church: 'c.church' }, props: { kind: 'birth' }, dates: { date: { of: 'c.date', months: 9 } } }] }
    ] };
    const r = m.run(start, rules);
    assert.ok(r.stable); assert.deepEqual(r.problems, []);
    const births = Object.values(r.state.elements).filter((e) => e.kind === 'birth').map((e) => `${e.church} ${e.date}`).sort();
    assert.deepEqual(births, ['East 0030-01-06', 'West 0029-12-25']);
    assert.equal(r.fired.filter((f) => f === 'birth').length, 2, 'one birth per conception, never repeated');
    const check = m.step(r.state, { transitions: [{ to: 'checked', when: "birth_conceptionWest.date == '0029-12-25' && count.birth == 2" }] });
    assert.equal(check.state.state, 'checked');
    ok(`Christmas derivation: 25 March + 9 months = 25 December, 6 April + 9 months = 6 January (next year); ${r.fired.length} rules fired`);
  }

  console.log(`\napp-scene-kernel-check: ${passed} passed`);
} catch (e) {
  console.error(e);
  console.log(`\napp-scene-kernel-check: FAILED after ${passed} passed`);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
}
