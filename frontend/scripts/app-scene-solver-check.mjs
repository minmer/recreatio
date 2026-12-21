/**
 * 2026-12-21 — THE STEPS SOLVED AWAY FROM THE PAGE (`scene/solverClient.ts`, `solverEngine.ts`): a blinker shown with the steps of a worker is
 * the blinker solved on the page — while it swings, when something burns, when the learner changes a part in the middle, in slow motion,
 * from the beginning again — and without a worker, or when it dies, the page goes on by itself. The worker is played here by the same
 * engine behind a mailbox that copies every message (`structuredClone`, as a real worker does).
 *
 *   node scripts/app-scene-solver-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { useLocale } from './i18n-node.mjs';

await useLocale('en');
const workspace = await mkdtemp(join(tmpdir(), 'app-scene-solver-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { drawingOf } from '${app}pages/motion/drawing';
export { Program } from '${app}pages/motion/liveRun';
export { SolverClient } from '${app}pages/motion/scene/solverClient';
export { SolverEngine } from '${app}pages/motion/scene/solverEngine';
`);
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let failed = 0;
let passed = 0;
const check = (name, ok, more = '') => { if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}  ${more}`); } };

const wires = (...l) => l.map(([a, b], i) => ({ id: `w${i + 1}`, kind: 'wire', a, b }));
const blinker = (rc, extra = {}) => ({
  type: 'drawing', w: 330, h: 300, sim: { auto: true, dt: 0.01, max: 600 }, ...extra,
  world: {
    kits: ['electronics'], space: { kind: 'free' }, allow: { edit: true, move: true, add: true, remove: true, connect: true },
    things: [
      { id: 'bat', kind: 'battery', x: 30, y: 150, turn: 270 }, { id: 'rc1', kind: 'resistor', R: rc }, { id: 'rc2', kind: 'resistor', R: rc },
      { id: 'led1', kind: 'led' }, { id: 'led2', kind: 'led' }, { id: 'rb1', kind: 'resistor', R: 10000 }, { id: 'rb2', kind: 'resistor', R: 10000 },
      { id: 'c1', kind: 'capacitor', C: 47 }, { id: 'c2', kind: 'capacitor', C: 100 }, { id: 't1', kind: 'transistor' }, { id: 't2', kind: 'transistor' },
      ...wires(['bat.plus', 'rc1.a'], ['bat.plus', 'rc2.a'], ['bat.plus', 'rb1.a'], ['bat.plus', 'rb2.a'], ['rc1.b', 'led1.anode'], ['rc2.b', 'led2.anode'],
        ['led1.cathode', 't1.c'], ['led2.cathode', 't2.c'], ['c1.plus', 't1.c'], ['c1.minus', 't2.b'], ['c2.plus', 't2.c'], ['c2.minus', 't1.b'],
        ['rb1.b', 't1.b'], ['rb2.b', 't2.b'], ['t1.e', 'bat.minus'], ['t2.e', 'bat.minus'])
    ]
  }
});
const MEASURE = ['period(led1.i)', 'max(led1.i)', 'max(led2.i)', 'avg(led1.i)', 'happened(any(things, damaged))'];

const open = [];
/** One scene twice — solved here, and with a "worker" that gets `slices` turns after every picture. */
function pair(doc, { slices = 6, die = -1 } = {}) {
  const live = M.drawingOf(doc).live;
  const work = [];
  const inbox = [];
  const out = { hear: null, fail: null };
  let engine = null;
  const make = (hear, fail) => {
    out.hear = hear; out.fail = fail;
    engine = new M.SolverEngine((a) => inbox.push(structuredClone(a)), (w) => work.push(w));
    return { post: (m) => { const c = structuredClone(m); work.push(() => engine.hear(c)); }, close: () => { work.length = 0; } };
  };
  for (const c of open.splice(0)) c.close();
  const program = () => new M.Program(live, { goal: 'period(led1.i) > 0', measure: MEASURE });
  const here = program();
  const there = program();
  const client = new M.SolverClient(live, {}, make);
  there.ahead = client;
  open.push(client);
  const both = [here, there];
  for (const p of both) p.act('run');
  const main = { here: 0, there: 0 };
  let n = 0;
  const frames = (count) => {
    for (let i = 0; i < count; i += 1) {
      n += 1;
      for (const [p, key] of [[here, 'here'], [there, 'there']]) { const t0 = performance.now(); p.advance(1 / 60, true); p.settle(); main[key] += performance.now() - t0; }
      if (n === die) out.fail();
      if (slices >= 1 || n % Math.round(1 / slices) === 0) for (let k = 0; k < slices && work.length > 0; k += 1) work.shift()();
      if (client.state !== 'given up') for (const a of inbox.splice(0)) out.hear(a);
    }
  };
  /** On a busy computer the page loses time (it says so and goes on): the one behind catches up, so that both are compared at the same moment. */
  const level = () => {
    for (let i = 0; i < 400; i += 1) {
      const d = here.value('t') - there.value('t');
      if (Math.abs(d) < 0.006) return;
      const p = d > 0 ? there : here;
      p.advance(Math.min(1 / 60, Math.abs(d)), true); p.settle();
      for (let k = 0; k < slices && work.length > 0; k += 1) work.shift()();
      if (client.state !== 'given up') for (const a of inbox.splice(0)) out.hear(a);
    }
  };
  return { here, there, both, client, frames, main, level };
}
const close = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 0.02 * Math.max(Math.abs(a), Math.abs(b), 1e-6) : a === b);
/** The same measures, the same burnt parts, at the same time. */
const same = (name, p, behind = 0.02) => {
  p.level();
  const a = p.here.measured();
  const b = p.there.measured();
  const burnt = (x) => x.world.things.filter((t) => t.env.damaged).map((t) => t.id).join();
  const dt = p.here.value('t') - p.there.value('t');
  check(name, a.every((v, i) => close(v, b[i])) && burnt(p.here) === burnt(p.there) && Math.abs(dt) <= behind, JSON.stringify({ a, b, burnt: [burnt(p.here), burnt(p.there)], dt, count: p.client.count }));
};

{
  const p = pair(blinker(150));
  p.frames(420);
  same('a blinker swings the same', p);
  check('… the page solves only until the worker is there', p.client.state === 'on' && p.client.count.here <= 2 && p.client.count.begun === 1, JSON.stringify(p.client.count));
  check('… and has much less to do', p.main.there < p.main.here * 0.6, JSON.stringify(p.main));
}
{
  const p = pair(blinker(5));
  p.frames(200);
  same('what burns, burns at the same moment', p);
  check('… something did burn', p.here.world.things.some((t) => t.env.damaged === 1));
}
{
  const p = pair(blinker(150));
  p.frames(150); p.level();
  for (const q of p.both) { q.workshop.editProp(q.world.get('bat'), 'U', 5); q.settle(); }
  p.frames(330);
  same('a value changed in the middle', p);
  check('… the worker began anew once, not at every picture', p.client.count.begun === 2, JSON.stringify(p.client.count));
  const was = p.here.measured()[1];
  for (const q of p.both) { q.workshop.undo(); q.settle(); }
  p.frames(330);
  same('… and taken back', p);
  check('… it swings differently again', !close(was, p.here.measured()[1]));
}
{
  const p = pair(blinker(150));
  p.frames(60);
  for (const q of p.both) { q.workshop.removeThing(q.world.get('c1')); q.settle(); }
  p.frames(60);
  check('a part taken away: no step for the old parts is played', p.both.every((q) => q.world.get('c1') === undefined) && close(p.here.world.get('led1').env.i, p.there.world.get('led1').env.i), JSON.stringify(p.both.map((q) => q.world.get('led1').env.i)));
  for (const q of p.both) { q.act('reset'); q.act('run'); q.settle(); }
  p.frames(30);
  check('from the beginning again', Math.abs(p.here.value('t') - p.there.value('t')) < 0.12 && p.there.value('t') < 0.6, `${p.here.value('t')} ${p.there.value('t')}`);
}
{
  const p = pair(blinker(150));
  p.frames(60); p.level();
  for (const q of p.both) q.pace = 0.1;
  p.frames(120);
  check('slow motion: smaller steps from the worker', p.client.count.begun === 2 && p.there.value('t') < 1.3 && Math.abs(p.here.value('t') - p.there.value('t')) < 0.03, `${p.here.value('t')} ${p.there.value('t')} ${JSON.stringify(p.client.count)}`);
}
{
  const p = pair(blinker(150, { rules: [{ when: 't > 0.5 && t < 0.52', do: 'pause' }] }));
  p.frames(120);
  check('a rule stops the time in both', p.both.every((q) => q.status === 'paused') && close(p.here.value('t'), p.there.value('t')), JSON.stringify(p.both.map((q) => [q.status, q.value('t')])));
}
{
  const p = pair(blinker(150), { slices: 0.05 });
  p.frames(300);
  check('a slow worker: the time waits, nothing jumps', p.client.state === 'on' && p.there.value('t') > 0.5 && p.there.world.things.every((t) => Number.isFinite(t.env.x)), `${p.there.value('t')}`);
}
{
  const p = pair(blinker(150), { die: 100 });
  p.frames(420);
  same('the worker dies: the page goes on by itself', p);
  check('… and asks no more', p.client.state === 'given up' && p.client.count.here > 300, JSON.stringify(p.client.count));
}
{
  const live = M.drawingOf(blinker(150)).live;
  const p = new M.Program(live);
  p.ahead = new M.SolverClient(live, {});
  p.act('run');
  for (let i = 0; i < 30; i += 1) { p.advance(1 / 60, true); p.settle(); }
  check('no worker at all (Node): as before', p.value('t') > 0.45 && p.ahead.state === 'given up');
}

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
