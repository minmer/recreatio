/**
 * 2026-12-24 — ERRORS FIXED ON THE WAY (SCREEN-ORDER.md §10, items 1, 3, 4, 5), pure, without a browser:
 *
 *   1  `benchKitsOfWorld`: a laboratory that names no kits gets the toolbox of its world MADE FOR its objects (a text toolbox for a
 *      text, a scene toolbox for a scene — `toolboxSorts`: by the original it copies, what it extends, its trials), never the first
 *      toolbox of the world; a world toolbox only for other sorts → the app's originals; a laboratory that names kits: as before
 *   3  `measuredBy`: a line is measured by the object whose names it uses, not by the first that compiles it; a line about a text is
 *      not taken by a scene; `mergeEnvs`: functions several objects give ask every object (lists together, a record once)
 *   4  `ownPart` / `targetList`: a task's own `targets` written as an object keyed by id (as the guide writes them) are read, and as a list
 *   5  `taskText` / `plainLine`: `{{finding:…}}` in a task's words is the checked value (none yet: „…"), never code; the text items of a
 *      task's content (`taskTextItems`) are what explains (and its conclusion once done)
 *
 *   node scripts/app-screen-fixes-check.mjs
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-screen-fixes-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { benchKitsOfWorld, takeOriginals, toolboxSorts, worldKitSource } from '${app}pages/motion/bench/worldKits';
export { makerOf, sampleOf } from '${app}pages/motion/bench/kitTrials';
export { measuredBy, mergeEnvs, sourceWords } from '${app}pages/motion/bench/verdict';
export { readGoalLines } from '${app}pages/motion/scene/goal';
export { compile, isExprError, makeRecord } from '${app}pages/motion/expr';
export { ownPart, targetList } from '${app}cogita/worksheet/bench/sheetCheck';
export { plainLine } from '${app}cogita/worksheet/bench/benchSheet';
export { taskText, taskTextItems } from '${app}cogita/worksheet/bench/sheetWords';
export { registerMakers } from '${app}cogita/kitReview';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty', '.png': 'empty', '.svg': 'empty' }, logLevel: 'error'
});

globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const w3 = (en, de, pl) => ({ en, de, pl });

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

  /* -- 1. the toolbox of an old laboratory --------------------------------------------------------------------------------------- */
  {
    /* the world: copies of the text and scene originals (with the base they extend), in the order text first — the order that lost
       the scene's tools before */
    const copies = m.takeOriginals([{ take: 'bench-text' }, { take: 'bench-scene' }, { take: 'electronics' }], []).take;
    const docs = copies.map((d, i) => ({ id: `k${i}`, data: d }));
    const cats = (set) => set.toolbox.categories.map((c) => c.id);
    assert.deepEqual(m.toolboxSorts(copies.find((d) => d.ref === 'bench-text'), docs), ['text']);
    assert.deepEqual(m.toolboxSorts(copies.find((d) => d.ref === 'bench-scene'), docs), ['scene']);
    assert.deepEqual(m.toolboxSorts(copies.find((d) => d.ref === 'bench-base'), docs), [], 'the base is for every sort: it says nothing');
    ok('toolboxSorts: a copy says what it is for by its original; the base says nothing');

    const scene = m.benchKitsOfWorld({ docs, sorts: ['scene'] });
    assert.equal(scene.fallback, false);
    assert.ok(cats(scene).includes('parts'), `a scene bench gets the scene toolbox (got ${cats(scene).join(',')})`);
    assert.ok(!cats(scene).includes('find'), 'not the text toolbox');
    const text = m.benchKitsOfWorld({ docs, sorts: ['text'] });
    assert.ok(cats(text).includes('find') && !cats(text).includes('parts'), `a text bench gets the text toolbox (got ${cats(text).join(',')})`);
    ok('a laboratory without kits on a scene bench: the scene toolbox of its world, not the first one (text)');

    /* a toolbox of the author's own that extends the scene original is for scenes too */
    const own = { ref: 'my-box', name: w3('Mine', 'Meins', 'Mój'), kits: [{ kind: 'toolbox', extend: 'bench-scene', categories: [{ id: 'mine', label: w3('Mine', 'Meins', 'Mój'), icon: 'parts', nodes: [{ each: 'stock' }] }], order: ['mine', 'parts'] }] };
    const docs2 = [...docs, { id: 'o', data: own }];
    assert.deepEqual(m.toolboxSorts(own, docs2), ['scene']);
    const mine = m.benchKitsOfWorld({ docs: docs2, sorts: ['scene'] });
    assert.ok(cats(mine).includes('mine'), `the author's scene toolbox comes first for a scene (got ${cats(mine).join(',')})`);
    const mineText = m.benchKitsOfWorld({ docs: docs2, sorts: ['text'] });
    assert.ok(!cats(mineText).includes('mine') && cats(mineText).includes('find'), 'and never for a text');
    ok('a toolbox that extends an original is for that original\'s sort (through the world\'s kits)');

    /* only a text toolbox in the world, a scene bench: the app's original for scenes */
    const onlyText = m.takeOriginals([{ take: 'bench-text' }], []).take.map((d, i) => ({ id: `t${i}`, data: d }));
    const fell = m.benchKitsOfWorld({ docs: onlyText, sorts: ['scene'] });
    assert.ok(cats(fell).includes('parts') && !cats(fell).includes('find'), `no toolbox for scenes in the world → the original (got ${cats(fell).join(',')})`);
    ok('a world toolbox only for another sort → the app\'s original for the bench\'s sort');

    /* a laboratory that names its kits gets exactly those (here: the text toolbox on a scene bench, as written) */
    const named = m.benchKitsOfWorld({ docs, kits: ['bench-text'], sorts: ['scene'] });
    assert.ok(cats(named).includes('find'), 'named kits as before');
    /* a world without bench kits: as before (the originals for its sorts) */
    const legacy = m.benchKitsOfWorld({ docs: [], sorts: ['scene'] });
    assert.equal(legacy.fallback, true);
    assert.ok(cats(legacy).includes('parts'));
    /* no sorts said (the import's review of a lab): every toolbox of the world, as before */
    const all = m.benchKitsOfWorld({ docs });
    assert.ok(all.toolbox.categories.length > 0);
    ok('named kits, a world without bench kits and a bench without sorts: unchanged');
  }

  /* -- 3. several objects: who measures a line, the names merged ------------------------------------------------------------------- */
  {
    assert.deepEqual(m.sourceWords('max(led2.i) > 0.1 && "led1" != b.x').names, ['led2', 'b']);
    assert.deepEqual(m.sourceWords('max(led2.i) > 0.1 && segments("t") ').calls, ['max', 'segments']);
    ok('sourceWords: the names a line starts from and the functions it calls (not in quotes, not after a dot)');

    const lines = m.readGoalLines([{ id: 'a', when: 'led1.on > 0' }, { id: 'b', when: 'led2.on > 0' }, { id: 'c', when: 'count(words("two")) > 0' }]);
    const asked = [];
    /* two scenes that compile ANY line (a scene compiles with 0 for a name it does not know), each with its own names */
    const sceneOf = (name, value) => ({
      line: (when) => ({ run: () => { asked.push([name, when]); return when.includes(name) ? value : 0; } }),
      env: () => ({ names: { [name]: 1, time: 0 }, functions: new Map() })
    });
    const s1 = sceneOf('led1', 0);
    const s2 = sceneOf('led2', 1);
    const text = { env: () => ({ names: { two: 1 }, functions: new Map([['words', { min: 1, max: 2, run: () => [] }]]) }) };
    const measured = m.measuredBy([s1, s2, text], lines);
    assert.equal(measured('led2.on > 0'), true, 'a line about the second scene is measured by the second scene');
    assert.equal(measured('led1.on > 0'), false, 'one about the first by the first');
    assert.equal(measured('count(words("two")) > 0'), null, 'a line about the text is taken by no scene (the verdict asks it)');
    assert.ok(!asked.some(([who, when]) => who === 'led1' && when.includes('led2')), 'the first scene never answered for the second');
    /* the old way still works: makers alone (no names said) → the first that compiles */
    const plain = m.measuredBy([{ line: () => ({ run: () => 1 }) }, { line: () => ({ run: () => 0 }) }], lines);
    assert.equal(plain('led2.on > 0'), true);
    ok('measuredBy: by the object whose names the line uses; a scene never takes a line about a text');

    /* two real texts (two runs, two ids): their functions merged */
    m.registerMakers(m.worldKitSource([], true));
    const kits = m.benchKitsOfWorld({ docs: [], sorts: ['text'] });
    const sample = m.sampleOf('text', kits);
    const other = JSON.parse(JSON.stringify(sample).replace(/"id":"one"/g, '"id":"two"').replace('The bell rang', 'A dog barked'));
    const t1 = m.makerOf('text').make(sample, kits);
    const t2 = m.makerOf('text').make(other, kits);
    assert.ok(t1 !== null && t2 !== null, 'two texts');
    const view = { groups: [], members: [] };
    const merged = m.mergeEnvs([t1.env(view), t2.env(view)]);
    assert.ok('one' in merged.names && 'two' in merged.names, 'the names of both texts');
    const run = (src) => { const e = m.compile(src, { known: () => true, lists: true, functions: merged.functions }); assert.ok(!m.isExprError(e), `${src}: ${e.error ?? ''}`); return e.run(merged.names); };
    const firstOnly = new Map(t1.env(view).functions);
    const before = m.compile('words("two")', { known: () => true, lists: true, functions: firstOnly }).run({});
    assert.equal(before.length, 0, 'before: the first text\'s words() knows nothing of the second text');
    assert.ok(run('words("two")').length > 0, 'merged: words("two") is asked of the text that has it');
    assert.ok(run('words("one")').length > 0, 'and words("one") of the first');
    assert.equal(run('words("one")').length, t1.env(view).functions.get('words').run(['one']).length, 'nothing doubled');
    ok('mergeEnvs: a function two texts give asks both (words of the second text are found)');

    /* lists put together, a record two objects give alike counted once, else the first answer that is not empty */
    const rec = m.makeRecord({ id: 'x' });
    const a = { names: { n: 1, xs: [1] }, functions: new Map([['segments', { min: 0, max: 2, run: () => [rec] }], ['count1', { min: 0, max: 0, run: () => 0 }], ['only', { min: 0, max: 0, run: () => 'a' }]]) };
    const b = { names: { n: 2, xs: [2], m: 3 }, functions: new Map([['segments', { min: 0, max: 2, run: () => [m.makeRecord({ id: 'x' }), m.makeRecord({ id: 'y' })] }], ['count1', { min: 0, max: 0, run: () => 5 }]]) };
    const ab = m.mergeEnvs([a, null, b]);
    assert.equal(ab.names.n, 1, 'a name two objects give: the first');
    assert.deepEqual(ab.names.xs, [1, 2], 'two lists: together');
    assert.equal(ab.names.m, 3);
    assert.equal(ab.functions.get('segments').run([]).length, 2, 'segments of both, the same record once');
    assert.equal(ab.functions.get('count1').run([]), 5, 'a number: the first that is not 0');
    assert.equal(ab.functions.get('only'), a.functions.get('only'), 'a function only one object gives: as it is');
    ok('mergeEnvs: names first-wins (lists together), functions ask every object');
  }

  /* -- 4. a task's own targets written as an object ------------------------------------------------------------------------------- */
  {
    const deeds = { label: 'What the baker does', places: [{ id: 'p1', text: 'one', loc: '1', words: [1, 2] }] };
    assert.deepEqual(m.targetList({ deeds }), [{ ...deeds, id: 'deeds' }]);
    assert.deepEqual(m.targetList([{ id: 'deeds', ...deeds }]), [{ id: 'deeds', ...deeds }]);
    assert.deepEqual(m.targetList(undefined), []);
    const kits = { checks: undefined, defaults: undefined };
    const task = { id: 'task1', title: '', text: '', goal: [{ when: 'found("deeds")' }], targets: { deeds } };
    const part = m.ownPart({ targets: undefined }, task, kits);
    assert.ok(part !== null, 'the task has its own goal');
    assert.deepEqual(part.targets.map((x) => x.id), ['deeds'], 'the target written as an object is read');
    assert.equal(part.targets[0].places.length, 1);
    /* the worksheet's own targets stand under the task's (the task's wins on the same id), both as objects */
    const ws = { targets: { deeds: { label: 'other', places: [{ id: 'q', text: 'one', loc: '2' }] }, more: { places: [{ id: 'r', text: 'one', loc: '1' }] } } };
    const both = m.ownPart(ws, task, kits);
    assert.deepEqual(both.targets.map((x) => x.id), ['deeds', 'more']);
    assert.equal(both.targets[0].label, 'What the baker does');
    ok('ownPart: targets written as an object keyed by id (as the guide says) and as a list');
  }

  /* -- 5. findings in a task's words, the text items of its content ------------------------------------------------------------- */
  {
    assert.equal(m.plainLine('Use {{finding:u}} here'), 'Use … here', 'a finding not put in is „…", never code');
    const whole = { findings: new Map([['u', { finding: { id: 'u', task: 'measure', type: 'number', unit: 'V' }, key: { type: 'number', value: 4.5, text: '4.5', unit: 'V' } }]]) };
    const p = { id: 'b', task: { id: 'b', title: 'T', text: 'The voltage is **{{finding:u}}**.' }, items: [
      { kind: 'text', key: 'x1', text: 'Read {{finding:u}} first.', role: 'explain' },
      { kind: 'text', key: 'x2', text: 'Well done.', role: 'feedback', when: 'right' },
      { kind: 'text', key: 'x3', text: 'So it is.', role: 'conclusion' },
      { kind: 'question', key: 'q1', question: 'q', label: '', role: 'question' }
    ] };
    const before = { done: new Set(), submissions: new Map() };
    const after = { done: new Set(['measure']), submissions: new Map() };
    assert.equal(m.taskText(p, whole, before), 'The voltage is ….');
    assert.equal(m.taskText(p, whole, after), 'The voltage is 4.5 V.');
    assert.deepEqual(m.taskTextItems(p).map((c) => c.key), ['x1'], 'what explains (never the feedback of an answer)');
    assert.deepEqual(m.taskTextItems(p, true).map((c) => c.key), ['x1', 'x3'], 'and the conclusion once done');
    ok('taskText: findings put in (none yet: „…"); taskTextItems: what explains, the conclusion when done');
  }

  console.log(`\napp-screen-fixes-check: ${passed} groups passed`);
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
}
