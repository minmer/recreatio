/**
 * ORBIS — THE CURVES (order 4.3), measured: the capped curve is today's value cut at 100 percent, the dates agree with a
 * fine scan to the millisecond, and two curves for all covers show a group nearly as the complete list does.
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { useLocale } from './i18n-node.mjs';

await useLocale('en');
const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-curves-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), ['orbis/core/curves', 'orbis/core/types', 'cogita/knowness'].map((f) => `export * from '${app}${f}';\n`).join(''));
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', loader: { '.css': 'empty' } });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
let failed = 0;
const check = (name, fn) => { try { const more = fn(); passed += 1; console.log(`ok   ${name}${more ? ` — ${more}` : ''}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

let seed = 20261229;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const MIN = 60_000;
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 1);

/** A history as learners have it: a few answers at growing distances, now and then a mistake. */
const history = (end, wrong = 0.15) => {
  const marks = [];
  let at = end - rnd() * 200 * DAY;
  let gap = 10 * MIN * (1 + rnd() * 5);
  for (let i = 0; i < 1 + Math.floor(rnd() * 7) && at < end; i += 1) {
    marks.push({ at: Math.floor(at), correctness: rnd() < wrong ? rnd() * 0.8 : 1 });
    at += gap;
    gap *= 1.5 + rnd() * 3;
  }
  return marks;
};
const point = (state) => ({ share: 1, curve: M.curveOf(state) });

try {
  check('one curve: today\'s knowness, cut at 100 percent; partly right is cut first and then multiplied', () => {
    for (let i = 0; i < 2000; i += 1) {
      const state = M.stateOf(history(T0));
      const curve = M.curveOf(state);
      const at = state.at + Math.floor(rnd() * 5 * state.interval);
      const today = M.knownessAt({ ...state, q: 1 }, at);
      near(M.valueAt(curve, at), Math.min(1, today) * (state.q >= 0.9 ? 1 : state.q), 1e-7);
    }
    const third = M.curveOf(M.step(null, { at: T0, correctness: 1 / 3 }));
    near(M.valueAt(third, T0), 1 / 3);
  });
  check('a right answer: secure for exactly its interval (15 minutes), 30 and 10 percent where the formula says', () => {
    const state = M.step(null, { at: T0, correctness: 1 });
    const dates = M.datesOf([point(state)], T0);
    near(dates.due - T0, 15 * MIN, 1);
    /* The tolerance of 1e-9 for rounding errors makes up to 10 of these 100 million milliseconds. √(10/(1+9x)) = level  →  x = (10/level² − 1)/9 */
    near(dates.warn - T0, 15 * MIN * (10 / 0.09 - 1) / 9, 10);
    near(dates.gone - T0, 15 * MIN * (10 / 0.01 - 1) / 9, 10);
  });
  check('60 and 40 percent: 100 until the first of the two falls; three thirds make 100; a cover of 30 never brings more', () => {
    const a = M.curveOf({ at: T0, interval: 1 * DAY, elapsed: 0, best: 0, q: 1, lapsed: false, answers: 1 });
    const b = M.curveOf({ at: T0, interval: 9 * DAY, elapsed: 0, best: 0, q: 1, lapsed: false, answers: 1 });
    const both = [{ share: 0.6, curve: a }, { share: 0.4, curve: b }];
    assert.equal(M.sumAt(both, T0), 1);
    near(M.datesOf(both, T0).due, T0 + DAY, 1);
    const third = { share: 1 / 3, curve: a };
    assert.equal(M.sumAt([third, third, third], T0), 1);
    near(M.datesOf([third, third, third], T0).due, T0 + DAY, 1);
    near(M.sumAt([{ share: 0.3, curve: a }], T0), 0.3);
    assert.deepEqual([M.datesOf([{ share: 0.25, curve: a }], T0).due, M.datesOf([{ share: 0.25, curve: a }], T0).warn], [null, null]);
  });

  /** A group: 2 to 30 covers from independent questions with shares of 5 to 100 percent. */
  const group = () => Array.from({ length: 2 + Math.floor(rnd() * 29) }, () => ({ share: Math.round(5 + rnd() * 95) / 100, curve: M.curveOfMarks(history(T0)) }));

  check('dates exact to the millisecond against a fine scan (400 groups)', () => {
    let scanned = 0;
    for (let i = 0; i < 400; i += 1) {
      const terms = group();
      const dates = M.datesOf(terms, T0);
      for (const [name, level] of [['due', 1], ['warn', 0.3], ['gone', 0.1]]) {
        const holds = (t) => M.sumAt(terms, t) >= level - M.EPS;
        if (dates[name] === null) { assert.ok(!holds(T0)); continue; }
        assert.ok(holds(dates[name]), `${name} does not hold at its date`);
        assert.ok(!holds(dates[name] + 1), `${name} still holds a millisecond later`);
        for (let k = 1; k <= 200; k += 1) {
          assert.ok(holds(T0 + Math.floor((dates[name] - T0) * k / 200)), `${name} breaks off before its date`);
          assert.ok(!holds(dates[name] + 1 + Math.floor((dates[name] - T0 + DAY) * k / 50)), `${name} comes back after its date`);
          scanned += 2;
        }
      }
    }
    return `${scanned} moments`;
  });

  const off = (terms, shown) => {
    const longest = Math.max(...terms.map((t) => (t.curve.height > 0 ? (t.curve.scale / t.curve.height) ** 2 + t.curve.start - T0 : 0)), DAY);
    let worst = 0;
    for (let k = 0; k <= 400; k += 1) {
      const at = T0 + (k === 0 ? 0 : MIN * (longest * 60 / MIN) ** (k / 400));
      worst = Math.max(worst, Math.abs(M.sumAt(terms, at) - Math.min(1, shown.reduce((s, c) => s + M.valueAt(c, at), 0))));
    }
    return worst;
  };
  const p95 = (list) => list.slice().sort((a, b) => a - b)[Math.floor(list.length * 0.95)] * 100;
  const samples = Array.from({ length: 2000 }, group);
  check('order 4.3: 2,000 random groups, two curves off by at most about 6 points in 95 of 100', () => {
    const two = p95(samples.map((terms) => { const s = M.split(terms, T0); return off(terms, [s.quick, s.slow]); }));
    const one = p95(samples.map((terms) => off(terms, [M.fit(terms, T0)])));
    assert.ok(two <= 6.5, `two curves: ${two.toFixed(1)}, one curve: ${one.toFixed(1)}`);
    assert.ok(one > two);
    return `two curves ${two.toFixed(1)}, a single one ${one.toFixed(1)} points`;
  });
  check('nothing known, a single cover, everything at once: the split stays exact', () => {
    assert.deepEqual(M.split([], T0), { quick: M.FLAT_ZERO, slow: M.FLAT_ZERO });
    const one = { share: 0.4, curve: M.curveOfMarks([{ at: T0 - DAY, correctness: 1 }, { at: T0, correctness: 1 }]) };
    for (const terms of [[one], [one, one, one]]) {
      const s = M.split(terms, T0);
      assert.ok(off(terms, [s.quick, s.slow]) < 0.001);
    }
  });
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
