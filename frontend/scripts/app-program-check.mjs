/**
 * 2026-12-22 — THE PROGRAM AS A BENCH OBJECT (WORKBENCH-ORDER.md §8.1, story 2.3; ledger P1–P5) — pure, without a browser.
 *
 *   1. The kit `program-base`: eight statements in three languages, its own runs (trials of a run) pass.
 *   2. Story 2.3 on a small traffic-light scene: "1 of 3 works"; inserting "wait … s" (by the object's steps, as a tap would)
 *      makes it 2; a longer wait 3 of 3; "never both green" fails when the pedestrians' red is removed and passes again after
 *      undo by snapshot; "at least 5 s" measured over the run; the working line in the trace.
 *   3. A program that never waits is stopped with a sentence; the step limit stops a long run; neither hangs.
 *   4. Tap only: insert, move up/down, remove, set a place; a block that opens brings its end; groups, notes and links on lines.
 *   5. Without a scene the program writes into the small table.
 *   6. A Python question as an object: its cases are goal lines and tick from the runner's results (Python stand-in).
 *   7. The original `program-base` read by the bench kits beside `bench-program`: its statements fill the object's stock.
 *   8. What the bench asks (FRAME): a value place as a tool through the kits' runner (`placeTool`, `valuesAt`), `running()`,
 *      and the words of a line never saying a unit twice.
 *
 *   node scripts/app-program-check.mjs
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-program-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const entry = join(workspace, 'entry.tsx');
await writeFile(entry, `
export * from '${app}pages/motion/program/programModel';
export * from '${app}pages/motion/program/programRun';
export { makeProgramObject } from '${app}pages/motion/bench/objects/programObject';
export { makePythonObject } from '${app}pages/motion/bench/objects/pythonObject';
export { freshRun } from '${app}pages/motion/program/programClient';
export { t } from '${app}core/i18n';
export { original } from '${app}pages/motion/bench/originals';
export { readBenchKits } from '${app}pages/motion/bench/benchKits';
export { askViews, runTool } from '${app}pages/motion/bench/toolRun';
export { memoryGroups } from '${app}pages/motion/bench/kitTrials';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});

globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };

/** The small traffic-light scene of story 2.3 (synthetic): two lights whose one value the program sets. */
export const TRAFFIC = {
  size: [240, 120], elements: [{ type: 'world' }],
  world: {
    kinds: [
      { name: 'lamp3', label: 'Traffic light', box: [90, 30], props: [{ name: 'light', value: 0, min: 0, max: 2, step: 1, label: 'light' }] },
      { name: 'lamp2', label: 'Pedestrian light', box: [90, 30], props: [{ name: 'light', value: 0, min: 0, max: 1, step: 1, label: 'light' }] }
    ],
    things: [
      { id: 'cars', kind: 'lamp3', text: 'Sygnalizator dla aut', x: 60, y: 60 },
      { id: 'walk', kind: 'lamp2', text: 'Sygnalizator dla pieszych', x: 180, y: 60 }
    ]
  }
};
const RED = { en: 'red', de: 'rot', pl: 'czerwone' };
const YELLOW = { en: 'yellow', de: 'gelb', pl: 'żółte' };
const GREEN = { en: 'green', de: 'grün', pl: 'zielone' };
export const PROGRAM = {
  drawing: TRAFFIC,
  named: {
    'lamp3.light': [{ value: 0, label: RED, color: 'red' }, { value: 1, label: YELLOW, color: 'yellow' }, { value: 2, label: GREEN, color: 'green' }],
    'lamp2.light': [{ value: 0, label: RED, color: 'red' }, { value: 1, label: GREEN, color: 'green' }]
  },
  goal: [
    { id: 'yellow', when: 'happened(cars.light == 1)', label: { en: 'Cars see yellow before red', pl: 'Auta widzą żółte przed czerwonym' } },
    { id: 'never', when: '!happened(cars.light == 2 && walk.light == 1)', label: { en: 'Pedestrians never have green while cars have green', pl: 'Piesi nigdy nie mają zielonego, gdy auta mają zielone' } },
    { id: 'five', when: 'high(walk.light) >= 5', label: { en: 'Pedestrians have at least 5 seconds', pl: 'Piesi mają co najmniej 5 sekund' } }
  ],
  seconds: 40,
  lines: [
    { id: 'l1', st: 'program-base#always' },
    { id: 'l2', st: 'program-base#set', v: { target: 'cars.light', value: 2 } },
    { id: 'l3', st: 'program-base#wait', v: { s: 4 } },
    { id: 'l4', st: 'program-base#set', v: { target: 'cars.light', value: 1 } },
    { id: 'l5', st: 'program-base#set', v: { target: 'cars.light', value: 0 } },
    { id: 'l6', st: 'program-base#set', v: { target: 'walk.light', value: 1 } },
    { id: 'l7', st: 'program-base#wait', v: { s: 3 } },
    { id: 'l8', st: 'program-base#set', v: { target: 'walk.light', value: 0 } },
    { id: 'l9', st: 'program-base#end' }
  ]
};

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const kit = JSON.parse(await readFile(join(process.cwd(), 'src/app/pages/motion/bench/kits/program-base.json'), 'utf8'));
  const run = async (input) => m.runProgram(input);

  /* -- 1. the kit -------------------------------------------------------------------------------------------------------- */
  {
    const st = m.readProgramKits([kit], 'pl');
    assert.deepEqual([...st.keys()], ['set', 'wait', 'until', 'repeat', 'always', 'if', 'otherwise', 'end'].map((x) => `program-base#${x}`));
    for (const s of kit.statements) for (const key of ['label', 'words']) for (const lang of ['en', 'de', 'pl']) assert.ok(typeof s[key]?.[lang] === 'string' && s[key][lang] !== '', `${s.id}.${key}.${lang}`);
    assert.equal(st.get('program-base#wait').label, 'czekaj … s');
    assert.equal(m.readProgramKits([kit], 'de').get('program-base#set').words, 'setze {target} auf {value}');
    const trials = m.kitTrials(kit, 'en');
    assert.equal(trials.length, 2);
    for (const x of trials) assert.ok(x.ok, `trial ${x.name}: ${x.why}`);
    ok('kit program-base: 8 statements in en/de/pl, described (words, ask, do), its 2 trials pass');
  }

  const object = (spec = PROGRAM, extra = {}) => m.makeProgramObject({ id: 'prog', name: 'Program', spec, statements: [kit], lang: 'pl', run, delay: 0, ...extra });
  const count = (r) => `${r.goals.filter((g) => g.holds === true).length} of ${r.goals.length}`;
  const A = (line) => ({ object: 'prog', at: { line } });

  /* -- 2. story 2.3 ------------------------------------------------------------------------------------------------------- */
  const p = object();
  {
    assert.deepEqual(p.targets.map((x) => [x.id, x.label]), [['cars.light', 'Sygnalizator dla aut'], ['walk.light', 'Sygnalizator dla pieszych']]);
    assert.equal(p.lineWords(p.state().lines[1]), 'ustaw Sygnalizator dla aut na zielone');
    const r = await p.settled();
    assert.equal(r.stopped, null);
    assert.equal(count(r), '1 of 3', JSON.stringify(r.goals));
    assert.deepEqual(r.goals.map((g) => g.holds), [false, true, false]);
    /* the working line: while the cars wait for 4 s it is line 3 (index 2), then the pedestrians' wait (index 6) */
    assert.equal(m.traceAt(r.trace, 2).line, 2);
    assert.equal(m.traceAt(r.trace, 5).line, 6);
    assert.deepEqual(m.traceAt(r.trace, 2).values, { 'cars.light': 2, 'walk.light': 0 });
    assert.deepEqual(m.traceAt(r.trace, 5).values, { 'cars.light': 0, 'walk.light': 1 });
    ok('story 2.3: the traffic light scene, lines read in Polish, "1 of 3 works"; the working line and the values in the trace');
  }
  const before = p.snapshot();
  {
    /* Blocks → "wait … s" inserted at the chosen line (after "set cars to yellow"), as the tool would hand it over */
    assert.equal(p.perform({ insert: 'block', at: 'a' }, { block: 'program-base#wait', a: [A('l4')] }), true);
    const lines = p.state().lines;
    assert.equal(lines[4].st, 'program-base#wait');
    assert.equal(lines[4].v.s, 1);
    assert.equal(p.focus(), lines[4].id);
    const r = await p.settled();
    assert.equal(count(r), '2 of 3');
    /* the pedestrians' wait made longer by tapping its value place */
    assert.equal(p.perform({ set: { 'a.s': 'v' } }, { a: [A('l7')], v: 6 }), true);
    const r2 = await p.settled();
    assert.equal(count(r2), '3 of 3', JSON.stringify(r2.goals));
    ok('story 2.3: inserting "wait … s" makes it "2 of 3 works", a longer wait "3 of 3" — every change runs fresh');
  }
  {
    const good = p.snapshot();
    assert.equal(p.perform({ remove: 'a' }, { a: [A('l8')] }), true);
    const r = await p.settled();
    assert.equal(r.goals.find((g) => g.id === 'never').holds, false, 'never both green fails without the red');
    p.load(good);
    const r2 = await p.settled();
    assert.equal(r2.goals.find((g) => g.id === 'never').holds, true);
    assert.equal(count(r2), '3 of 3');
    /* the object's own undo goes back over the same changes */
    p.load(before);
    assert.equal(count(await p.settled()), '1 of 3');
    p.load(good);
    ok('"never both green" fails (the pedestrians\' red removed) and passes again; undo by snapshot brings each state back');
  }
  {
    const short = JSON.parse(JSON.stringify(p.snapshot()));
    short.lines.find((l) => l.id === 'l7').v.s = 4;
    p.load(short);
    const r = await p.settled();
    assert.equal(r.goals.find((g) => g.id === 'five').holds, false, 'four seconds are not five');
    short.lines.find((l) => l.id === 'l7').v.s = 5;
    p.load(short);
    assert.equal((await p.settled()).goals.find((g) => g.id === 'five').holds, true, 'five seconds are enough');
    ok('"at least 5 s" is measured over the run: 4 s ✗, 5 s ✓');
  }

  /* -- 3. stopped, never frozen ----------------------------------------------------------------------------------------- */
  {
    const endless = { ...PROGRAM, lines: [{ st: 'program-base#always' }, { st: 'program-base#set', v: { target: 'cars.light', value: 2 } }, { st: 'program-base#set', v: { target: 'cars.light', value: 0 } }, { st: 'program-base#end' }] };
    const began = Date.now();
    const q = object(endless);
    const r = await q.settled();
    assert.ok(Date.now() - began < 3000, 'stopped at once');
    assert.equal(r.stopped?.kind, 'noWait');
    assert.equal(r.stopped.loop, 0);
    const words = m.t('program.run.noWait', { line: r.stopped.line + 1, loop: r.stopped.loop + 1 });
    assert.ok(/zatrzymany/.test(words) && words.includes('1'), words);
    assert.ok(r.goals.every((g) => g.holds !== null), 'the goals are still judged');
    ok(`a program that never waits is stopped with a sentence („${words.slice(0, 60)}…")`);

    const many = { ...PROGRAM, steps: 50, lines: [{ st: 'program-base#repeat', v: { n: 1000 } }, { st: 'program-base#set', v: { target: 'cars.light', value: 2 } }, { st: 'program-base#wait', v: { s: 0.5 } }, { st: 'program-base#end' }] };
    const r2 = await object(many).settled();
    assert.equal(r2.stopped?.kind, 'steps');
    assert.equal(r2.stopped.steps, 50);
    assert.ok(r2.seconds < 40);
    assert.ok(/kroku|krokach/.test(m.t('program.run.steps', { count: 50, line: 2 })));
    ok('the step limit of a run stops a long program with its own sentence');
  }

  /* -- 4. tap only; groups, notes, links ---------------------------------------------------------------------------------- */
  {
    const q = object({ ...PROGRAM, lines: [] });
    assert.equal(q.perform({ insert: 'block' }, { block: 'program-base#set' }), true);
    assert.equal(q.perform({ insert: 'block', at: 'a' }, { block: 'program-base#repeat', a: [A(q.state().lines[0].id)] }), true);
    let lines = q.state().lines;
    assert.deepEqual(lines.map((l) => l.st.split('#')[1]), ['set', 'repeat', 'end'], 'an opening block brings its end');
    assert.deepEqual(q.shape().map((s) => s.depth), [0, 0, 0]);
    /* move the set line down, into the loop */
    assert.equal(q.perform({ move: 'a', to: 'down' }, { a: [A(lines[0].id)] }), true);
    lines = q.state().lines;
    assert.deepEqual(lines.map((l) => l.st.split('#')[1]), ['repeat', 'set', 'end']);
    assert.deepEqual(q.shape().map((s) => s.depth), [0, 1, 0]);
    assert.equal(q.perform({ move: 'a', to: 'up' }, { a: [A(lines[1].id)] }), true);
    assert.equal(q.perform({ move: 'a', to: 'down' }, { a: [A(lines[1].id)] }), true);
    /* the target of a set line chosen by tap: its value follows the new target's names */
    const setId = q.state().lines.find((l) => l.st === 'program-base#set').id;
    assert.equal(q.perform({ set: { 'a.target': 'w' } }, { a: [A(setId)], w: 'walk.light' }), true);
    assert.equal(q.state().lines.find((l) => l.id === setId).v.target, 'walk.light');
    /* groups (the bench's registry), a note, a link */
    const view = { groups: [{ id: 'g1', kind: 'group', name: 'piesi', color: '#2a9d4b', letter: 'P' }], members: [] };
    assert.equal(q.perform({ mark: 'a', in: 'who' }, { a: [A(setId)], who: 'g1' }), true);
    assert.deepEqual(q.members().map((x) => [x.group, x.at.at.line]), [['g1', setId]]);
    assert.equal(q.env(view).functions.get('grouped').run(['piesi']), 1);
    assert.equal(q.perform({ write: 'a', text: 'n' }, { a: [A(setId)], n: 'zielone dla pieszych' }), true);
    assert.equal(q.properties(A(setId)).at(-1).value, 'zielone dla pieszych');
    const ids = q.state().lines.map((l) => l.id);
    assert.equal(q.perform({ connect: ['a', 'b'] }, { a: [A(ids[0])], b: [A(ids[2])] }), true);
    assert.equal(q.state().links.length, 1);
    assert.deepEqual(q.find('pieszych').map((x) => x.at.line), [setId]);
    assert.deepEqual(q.kindsAt(A(setId)), ['line', 'set', 'program-base#set']);
    assert.equal(q.stock().length, 8);
    /* removing the line takes its mark and link along; undo brings all back */
    assert.equal(q.perform({ remove: 'a' }, { a: [A(setId)] }), true);
    assert.equal(q.members().length, 0);
    assert.equal(q.undo(), true);
    assert.equal(q.members().length, 1);
    assert.equal(q.state().lines.find((l) => l.id === setId).note, 'zielone dla pieszych');
    ok('tap only: insert (with its end), move up/down into a block, choose values, remove, undo; groups, notes, links, Find on lines');
  }
  {
    const shapes = m.shapeOf(m.readLines([{ st: 'program-base#end' }, { st: 'program-base#if', v: {} }, { st: 'program-base#otherwise' }, { st: 'program-base#otherwise' }, { st: 'x#y' }]), m.readProgramKits([kit], 'en'));
    assert.deepEqual(shapes.map((s) => s.problem), ['lonelyEnd', 'notClosed', null, 'lonelyOtherwise', 'unknown']);
    ok('blocks that do not fit are named, never refused: a lonely end, an unclosed block, a second otherwise, an unknown statement');
  }

  /* -- 5. a table without a scene ---------------------------------------------------------------------------------------- */
  {
    const table = {
      table: [{ name: 'licznik', label: { pl: 'Licznik' }, value: 0, min: 0, max: 100 }],
      goal: [{ id: 'g', when: 'licznik == 3' }],
      lines: [{ st: 'program-base#repeat', v: { n: 3 } }, { st: 'program-base#set', v: { target: 'licznik', value: 1 } }, { st: 'program-base#wait', v: { s: 1 } }, { st: 'program-base#end' }]
    };
    const q = object(table);
    const r = await q.settled();
    assert.equal(r.end.licznik, 1);
    assert.equal(r.finished, true);
    /* an `if` that counts up: a value from the table itself */
    const counting = { ...table, lines: [
      { st: 'program-base#repeat', v: { n: 3 } },
      { st: 'program-base#if', v: { target: 'licznik', value: 2 } }, { st: 'program-base#set', v: { target: 'licznik', value: 3 } },
      { st: 'program-base#otherwise' }, { st: 'program-base#if', v: { target: 'licznik', value: 1 } }, { st: 'program-base#set', v: { target: 'licznik', value: 2 } },
      { st: 'program-base#otherwise' }, { st: 'program-base#set', v: { target: 'licznik', value: 1 } }, { st: 'program-base#end' }, { st: 'program-base#end' },
      { st: 'program-base#wait', v: { s: 1 } }, { st: 'program-base#end' }
    ] };
    const r2 = await object(counting).settled();
    assert.equal(r2.end.licznik, 3, JSON.stringify(r2.trace.slice(0, 6)));
    assert.equal(r2.goals[0].holds, true);
    assert.equal(q.lineWords(q.state().lines[1]), 'ustaw Licznik na 1');
    ok('without a scene the program writes into its small table; if/otherwise/repeat nest');
  }
  {
    /* the client without a worker (Node) runs here, bounded */
    const r = await m.freshRun({ spec: m.readProgramSpec(PROGRAM, 'en'), statements: [...m.readProgramKits([kit], 'en').values()], lines: m.readLines(PROGRAM.lines) });
    assert.equal(count(r), '1 of 3');
    ok('the fresh run through the client (no worker in Node: done here, the same result)');
  }

  /* -- 6. Python on the bench --------------------------------------------------------------------------------------------- */
  {
    const line = {
      async ask(msg) {
        if (msg.type === 'ready') return { id: '', ok: true, result: { ready: true } };
        if (msg.type === 'load') return { id: '', ok: true, result: { status: 'ready', questionError: null } };
        if (msg.type === 'make') return { id: '', ok: true, result: { ok: true, input: '[5]', expected: '[5]' } };
        const input = msg.type === 'example' ? msg.input : '[5]';
        const right = !/\[2\]/.test(input);
        return { id: '', ok: true, result: { ok: right, input, expected: input, got: right ? input : '[0]', error: null, printed: null } };
      }
    };
    const py = m.makePythonObject({ id: 'py', name: 'Python', answer: { task: '', starter: 'def transform(x):\n    return x\n', createInput: 'c', reference: 'r', cases: 2, tests: [{ input: [1], output: [1] }, { input: [2], output: [2] }] }, line });
    assert.deepEqual(py.goalLines().map((g) => g.id), ['example-1', 'example-2', 'hidden']);
    assert.ok(py.goalLines()[0].label.includes('transform([1]) → [1]'));
    const r = await py.runNow();
    assert.equal(r.total, 4);
    const env = py.env({ groups: [], members: [] });
    assert.deepEqual(['example-1', 'example-2'].map((x) => env.functions.get('case').run([x])), [1, 0]);
    assert.equal(env.functions.get('hidden').run([]), 1);
    assert.equal(py.perform({ mark: 'a', in: 'g' }, { a: [{ object: 'py', at: { line: 2 } }], g: 'g1' }), true);
    assert.deepEqual(py.members().map((x) => x.at.at.line), [2]);
    py.setCode('def transform(x):\n    return list(x)\n');
    assert.equal(py.last(), null, 'a change of the code makes the old result void');
    ok('a Python question on the bench: its cases are goal lines that tick from the runner (the runner unchanged); lines of code grouped');
  }

  /* 7. the original as the bench reads it: `program-base` beside `bench-program`, the statements by their lasting names (KITS) */
  {
    const base = m.original('program-base');
    assert.ok(base !== null, 'program-base is an original of the app');
    const kits = m.readBenchKits({ kits: ['bench-program', 'program-base'], lookup: (n) => m.original(n), lang: 'pl' });
    assert.ok(kits.statements.has('program-base#set') && kits.statements.has('program-base#end'), [...kits.statements.keys()].join(', '));
    assert.ok(kits.tools.has('bench-program#block'), 'the Blocks tool of the toolbox');
    const o = m.makeProgramObject({ id: 'p', name: 'P', spec: { table: [{ name: 'x', value: 0 }] }, statements: kits.statements, lang: 'pl', delay: 0 });
    assert.ok(o.stock().some((s) => s.id === 'program-base#always'));
    assert.equal(o.perform({ insert: 'what', at: 'a' }, { what: 'program-base#always', a: [] }), true);
    assert.deepEqual(o.state().lines.map((l) => l.st), ['program-base#always', 'program-base#end']);
    o.dispose?.();
    ok('program-base is an original; read through the bench kits beside bench-program, its statements fill the stock of the object');
  }

  /* 8. what the bench asks of the program (FRAME): its value places through the bench's ask row and the kits' runner, `valuesAt`,
   *    `running`, and the words of a line never saying a unit twice */
  {
    const q = object();
    await q.settled();
    const wait = q.state().lines.find((l) => l.id === 'l3');
    assert.equal(q.lineWords(wait), 'czekaj 4 s', 'the place shows its unit, the words do not repeat it');
    const en = m.makeProgramObject({ id: 'e', name: 'E', spec: PROGRAM, statements: [kit], lang: 'en', run, delay: 0 });
    assert.equal(en.lineWords(en.state().lines.find((l) => l.id === 'l3')), 'wait 4 s');
    en.dispose?.();
    /* an author's own kit that still writes the unit after the place: shown once */
    const twice = JSON.parse(JSON.stringify(kit));
    twice.statements.find((s) => s.id === 'wait').words = { en: 'wait {s} s, then on', pl: 'czekaj {s} s' };
    const tw = m.makeProgramObject({ id: 't', name: 'T', spec: PROGRAM, statements: [twice], lang: 'en', run, delay: 0 });
    assert.equal(tw.lineWords(tw.state().lines.find((l) => l.id === 'l3')), 'wait 4 s, then on');
    tw.dispose?.();

    /* valuesAt: a line's values for a tool's expressions; a mark or another object's address gives nothing */
    assert.deepEqual(q.valuesAt(A('l3')), { s: 4 });
    assert.deepEqual(q.valuesAt(A('l2')), { target: 'cars.light', value: 2 });
    assert.deepEqual(q.valuesAt({ object: 'other', at: { line: 'l3' } }), {});
    assert.deepEqual(q.valuesAt({ object: 'prog', at: { line: 'l3', group: 'g1' } }), {});

    /* the bench's context for the kits' runner (as FRAME builds it) */
    const groups = m.memoryGroups(['#b3261e']);
    const quiet = { open() {}, take() {}, check() {}, calculate() {}, show() {}, say() {} };
    const ctx = (a, choices = {}) => ({
      objects: new Map([['prog', q]]), a, b: [], choices, groups, bench: quiet,
      view: { groups: [], members: [], only: null, found: [], zoom: 1, layers: [], ghost: null }
    });

    /* a number place: asked as a number starting at the line's value (`a.s`, worked out through valuesAt), set by the runner */
    const tool = q.placeTool('l3', 's');
    assert.equal(tool.ask[0].value, 'a.s');
    const [view] = m.askViews(tool, ctx([A('l3')]));
    assert.deepEqual([view.number.value, view.number.unit, view.number.min, view.number.max, view.number.step], [4, 's', 0, 600, 0.5]);
    const out = m.runTool(tool, ctx([A('l3')], { v: 4.5 }));
    assert.ok(out.ok, out.why);
    assert.equal(q.state().lines.find((l) => l.id === 'l3').v.s, 4.5);
    /* the same value again is no failure (and no change) */
    const same = q.state();
    assert.ok(m.runTool(tool, ctx([A('l3')], { v: 4.5 })).ok);
    assert.equal(q.state(), same);
    /* limits hold: 900 s becomes 600 s */
    assert.ok(m.runTool(tool, ctx([A('l3')], { v: 900 })).ok);
    assert.equal(q.state().lines.find((l) => l.id === 'l3').v.s, 600);

    /* a choice: the bench answers with the chip's id as text; the program keeps the number */
    const value = q.placeTool('l2', 'value');
    assert.deepEqual(value.ask[0].choose.map((c) => [c.id, c.label]), [['0', 'czerwone'], ['1', 'żółte'], ['2', 'zielone']]);
    assert.ok(m.runTool(value, ctx([A('l2')], { v: '1' })).ok);
    assert.equal(q.state().lines.find((l) => l.id === 'l2').v.value, 1);
    /* the target: a choice of the targets; changing it keeps a value the new target has */
    const target = q.placeTool('l2', 'target');
    assert.deepEqual(target.ask[0].choose.map((c) => c.id), ['cars.light', 'walk.light']);
    assert.ok(m.runTool(target, ctx([A('l2')], { v: 'walk.light' })).ok);
    assert.deepEqual(q.valuesAt(A('l2')), { target: 'walk.light', value: 1 });
    /* what is not a value of the place is refused with the runner's sentence, nothing changes */
    const kept = q.state();
    const no = m.runTool(target, ctx([A('l2')], { v: 'nowhere' }));
    assert.equal(no.ok, false);
    assert.ok(no.why !== '');
    assert.equal(q.state(), kept);
    /* a kit's own tool with an expression over the line (`a.s + 0.5`) and a value read by `value: "a.s"` */
    const more = { id: 'more', label: '−100 s', icon: 'plus', on: ['line'], with: null, when: 'a.s > 100', why: '', ask: [], do: [{ set: { 'a.s': 'a.s - 100' } }], keep: false, say: '{a.s} s', kit: 'test' };
    assert.ok(m.runTool(more, ctx([A('l3')])).ok);
    assert.equal(q.state().lines.find((l) => l.id === 'l3').v.s, 500);

    /* running(): on while the playback goes, off when paused and when it ends by itself */
    await q.settled();
    assert.equal(q.running(), false);
    q.perform({ run: 'start' }, {});
    assert.equal(q.running(), true);
    q.perform({ run: 'pause' }, {});
    assert.equal(q.running(), false);
    const tiny = m.makeProgramObject({ id: 'tiny', name: 'T', spec: { table: [{ name: 'x', value: 0 }], seconds: 1, lines: [{ st: 'program-base#set', v: { target: 'x', value: 1 } }] }, statements: [kit], lang: 'pl', run, delay: 0 });
    await tiny.settled();
    tiny.perform({ run: 'start' }, {});
    assert.equal(tiny.running(), true);
    await new Promise((res) => setTimeout(res, 1300));
    assert.equal(tiny.running(), false, 'a run that ended by itself is no longer running');
    tiny.dispose?.();
    q.dispose?.();
    ok('the bench asks a value place through its ask row and the kits\' runner (number from `a.s`, chips as text kept as numbers, limits, refusals); valuesAt, running(); a unit never twice');
  }

  console.log(`\n${passed} passed`);
} catch (e) {
  console.error(`FAIL ${e instanceof Error ? e.stack : e}`);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
}
