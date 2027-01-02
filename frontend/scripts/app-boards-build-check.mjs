/**
 * A BOARD THAT IS BUILT UP, without a browser and without a sermon (`scheme/standing.ts`, `scheme/presence.ts`): a list of steps and a number are
 * enough. Every form, step by step: exactly what is expected is there, the same forwards, backwards and after a jump; nothing moves; no
 * connection without both ends, no line of the form without what it belongs to; at the end everything stands there but what was hidden.
 *
 *   node scripts/app-boards-build-check.mjs [-v]
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const loud = process.argv.includes('-v');
const workspace = await mkdtemp(join(tmpdir(), 'app-build-'));
const root = process.cwd().replace(/\\/g, '/');
const dir = `${root}/src/app/pages/motion/scene`;
await writeFile(join(workspace, 'entry.ts'), ['layout', 'standing', 'presence', 'moves', 'scheme', 'templates', 'spelled'].map((f) => `export * from '${dir}/scheme/${f}';`).join('\n') + `
export { inStep } from '${dir}/scheme/showStep';
export * as SAMPLES from '${root}/scripts/harness/schemeSamples';`);
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', nodePaths: [join(process.cwd(), 'node_modules')], outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': '{"DEV":false}' }, loader: { '.css': 'empty' }, logLevel: 'error' });
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
await rm(workspace, { recursive: true, force: true });
const { layoutScheme, standsAt, thingsOf, strengths, turns, comesWith, stepState, isEmpty, builtInBook: book, SAMPLES, movementOf } = M;
let passed = 0; const problems = [];
const check = (name, run) => { try { run(); passed += 1; if (loud) console.log(`  ✓ ${name}`); } catch (e) { problems.push(`${name}: ${e.message.split('\n')[0]}`); } };
const plain = (m) => JSON.stringify([...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
const rootOf = (id) => id.split('/')[0];

for (const s of SAMPLES.ALL) for (const [width, height] of [[390, 760], [1280, 640]]) {
  const name = `${s.id} ${s.form} ${width}`;
  const laid = layoutScheme(s, { width, height });
  const things = thingsOf(s, book);
  const roots = things.all.filter((id) => !id.includes('/'));
  /* each thing is named once, in the order of the board */
  const steps = roots.map((id) => ({ show: [id] }));
  const at = (i) => standsAt(things, steps, i);
  const seen = (i) => strengths(s, laid, book, at(i));
  check(`${name}: what is laid out is what the rule knows`, () => { for (const id of laid.boxes.keys()) assert.ok(things.all.includes(id), id); for (const l of laid.links) if (l.id.startsWith('l:')) assert.ok(things.links.some((x) => x.id === l.id), l.id); });
  check(`${name}: at every step exactly what was named`, () => {
    for (let i = -1; i < steps.length; i += 1) { const m = at(i); roots.forEach((id, n) => assert.equal(!isEmpty(m.get(id)), n <= i || things.bones.has(id), `${id} at ${i}`)); }
  });
  check(`${name}: nothing is missing at the end`, () => { assert.equal(at(steps.length - 1).size, 0); for (const [id, v] of seen(steps.length - 1)) assert.equal(v, 1, id); });
  check(`${name}: no connection without its ends, no line or word of the form for an empty place`, () => {
    for (let i = -1; i < steps.length; i += 1) {
      const v = seen(i); const there = (id) => (v.get(id) ?? 1) > 0;
      for (const l of laid.links) if (there(l.id)) for (const [end, any] of [[l.from, l.fromAny], [l.to, l.toAny]]) assert.ok((any ?? [end]).some(there), `${l.id} at ${i} without ${end}`);
      for (const r of laid.rules) { const rest = r.id.slice(r.id.indexOf(':') + 1); const own = r.of ?? (laid.boxes.has(rest) ? rest : undefined); if (own !== undefined) assert.equal(there(r.id), there(own), `${r.id} at ${i}`); }
    }
  });
  if (width === 1280 && loud) { const v = seen(-1); const left = [...laid.texts.filter((q) => q.of === '').map((q) => q.id), ...laid.rules.map((r) => r.id), ...things.all].filter((id) => (v.get(id) ?? 1) > 0); console.log(`    bones of ${s.form} (${s.id}): ${left.join(', ')}`); }
  check(`${name}: every new thing gets its turn, not faster than one reads`, () => {
    for (let i = 0; i < steps.length; i += 1) {
      const ids = comesWith(things, at(i - 1), at(i)); const m = movementOf(s, laid, book, roots[i], []);
      const out = turns(laid, { ids, ms: 4000 }, m?.steps ?? [], m?.ms ?? 0);
      for (const id of ids) if (laid.boxes.has(id)) assert.ok(Number.isFinite(out.get(id)) && out.get(id) < 4000, `${id} at ${out.get(id)}`);
    }
    const all = turns(laid, { ids: things.all, ms: 300 }, [], 0); const own = roots.filter((id) => laid.boxes.has(id)).map((id) => all.get(id)).sort((a, b) => a - b);
    own.forEach((x, n) => { if (n > 0) assert.ok(x - own[n - 1] >= 349, `${x} after ${own[n - 1]}`); });
  });
  /* hidden and back again */
  const victim = roots.find((id) => things.links.some((l) => rootOf(l.from) === id || rootOf(l.to) === id)) ?? roots[0];
  const more = [...steps, { back: [victim] }, { hide: [victim] }, { show: [victim] }];
  check(`${name}: stands back, goes with its connections, comes again`, () => {
    const n = steps.length; const on = (i) => strengths(s, laid, book, standsAt(things, more, i));
    assert.equal(on(n).get(victim), 0.5); assert.equal(on(n + 1).get(victim), 0); assert.equal(on(n + 2).get(victim) ?? 1, 1);
    for (const l of things.links) if (rootOf(l.from) === victim || rootOf(l.to) === victim) assert.ok(isEmpty(standsAt(things, more, n + 1).get(l.id)), l.id);
    for (const id of roots) if (id !== victim) assert.equal(on(n + 1).get(id) ?? 1, 1, id);
    assert.equal(standsAt(things, more, n + 2).size, 0);
  });
  check(`${name}: unnamed things come with the last that is named; a board nobody names is simply there`, () => {
    assert.equal(standsAt(things, [{}, {}], 0).size, 0);
    if (roots.length > 2) { const two = [{ show: [roots[0]] }, { show: [roots[1]] }]; assert.ok(isEmpty(standsAt(things, two, 0).get(roots[2])) || things.bones.has(roots[2])); assert.equal(standsAt(things, two, 1).size, 0); }
  });
  check(`${name}: forwards, backwards and after a jump the same`, () => { const order = [0, 2, 1, steps.length - 1, -1, 1]; for (const i of order) assert.equal(plain(at(i)), plain(standsAt(things, steps.map((x) => ({ ...x })), i))); });
}
/* the same list for a drawing of anything: no sermon, no recording, no knowledge base */
{
  const s = { id: 'house', name: 'How a house stands', form: 'chain', items: ['ground', 'walls', 'roof', 'scaffold'].map((id) => ({ id, text: id, place: '' })), links: [{ id: 'bear', from: 'walls', to: 'roof', kind: 'carries' }], rows: [], columns: [], show: {} };
  const t = thingsOf(s, book);
  const steps = [{ show: ['ground'] }, { show: ['walls', 'scaffold'], highlight: ['walls'] }, { highlight: ['l:bear'] }, { back: ['ground'], hide: ['scaffold'] }];
  const say = (i) => t.all.map((id) => standsAt(t, steps, i).get(id) ?? 'there').join(' ');
  check('the example of the guide', () => {
    assert.equal(say(-1), 'notYet notYet notYet notYet'); assert.equal(say(0), 'there notYet notYet notYet'); assert.equal(say(1), 'there there notYet there'); assert.equal(say(2), 'there there there there'); assert.equal(say(3), 'back there there gone');
    const x = stepState(t, steps, 2, 3000); assert.deepEqual([...x.now], ['l:bear']); assert.deepEqual(x.comes.ids, ['roof', 'l:bear']);
  });
  check('a step of a scene says everything itself', () => { const q = { show: ['a', 'b'], hide: [] }; assert.equal(M.inStep(q, 'a', null), true); assert.equal(M.inStep(q, 'c', null), false); assert.equal(M.inStep(q, 'ab', ['a', 'b']), true); assert.equal(M.inStep({ show: null, hide: ['a'] }, 'a', null), false); });
}
for (const p of problems) console.log(`  ✗ ${p}`);
console.log(`boards built up: ${passed} checks passed, ${problems.length} failed`);
if (problems.length > 0) process.exitCode = 1;
