/**
 * THE KITS OF THE WORKBENCH (2026-12-22, package KITS: `pages/motion/bench/{benchKits,worldKits,kitTrials,labKits,originals}.ts`,
 * `importCheck/benchKitCheck.ts`) — pure, without a browser:
 *
 *   1. reading: the originals as a bench reads them; a foreign tool with every key; keys about rows and screens refused (K8)
 *   2. nearest wins: defaults and toolbox from the world kit → laboratory → worksheet → task (a task cannot change the toolbox)
 *   3. circles, a sixth category, a fourth level: notes, and the import stops
 *   4. a laboratory only narrows: changing how a kit of the world works is refused with a sentence; `limit` narrows ranges and the box
 *   5. take: copies with `basedOn` and version, their needs first, nothing doubled, `as`; an unknown original named
 *   6. a newer original is reported (with what changed), never taken over
 *   7. trials of the originals and of a foreign kit (one that fails says why); undo restores; a program kit's runs (by the program
 *      package); every tool of a program bench tried on the sample
 *   8. a change of a world kit: the laboratories that use it are judged again — the unchanged copy solves, the changed one does not
 *   9. the import check end to end (`check_import`): take, a toolbox with six categories, a worksheet using an unknown lab
 *  10. the import dialog's review (`cogita/kitReview.ts`): trials, every tool tried on a worksheet's own objects, a changed world kit
 *      replayed on the laboratory question that uses it (broken → named, harmless → still solves, unchanged → not replayed)
 *  11. what is offered is kit data: a text bench without the text model's defaults; renew for a scene kind that can be damaged; a
 *      value the box offers as a tool stepping through the box's values
 *  12. V10 in the dialog: the samples of a laboratory question that comes in, replayed through the grader — a mismatch, a solution
 *      short of the full score and an unknown constraint are named, a target without a nearly right sample is advice
 *  13. the calculator's one line is ADVICE in the import check (never a warning, never blocking), with its own group and level
 *  14. the toolbox's `each` entries are tried as the tray runs them: a group, a link kind, a layer and a stock item on a scene, a text
 *      kit's link kind and rule layer, every statement of a program; nothing that is not offered is tried
 *  15. K15 with samples: a changed kit of the world — a sample of a base question that the change breaks is named, one that failed
 *      with the kit as it was is not; a harmless change still solves
 *
 *   node scripts/app-bench-kits-check.mjs
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-bench-kits-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}pages/motion/bench/benchKits';
export * from '${app}pages/motion/bench/worldKits';
export * from '${app}pages/motion/bench/kitTrials';
export * from '${app}pages/motion/bench/labKits';
export * from '${app}pages/motion/bench/originals';
export * from '${app}pages/motion/bench/toolRun';
export { mergeKits } from '${app}pages/motion/scene/kits';
export { kitDiff } from '${app}pages/motion/scene/kitDiff';
export { takeKits, benchKitProblems } from '${app}importCheck/benchKitCheck';
export { checkImport } from '${app}importCheck/registry';
export { registerMakers, reviewKits, reviewWanted } from '${app}cogita/kitReview';
export { TEXT_OPTIONS_DEFAULT } from '${app}pages/motion/text/textModel';
export { checkKnowledge } from '${app}importCheck/knowledge';
export { finishCheck } from '${app}importCheck/check';
export { t } from '${app}core/i18n';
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
const clone = (x) => JSON.parse(JSON.stringify(x));
const codes = (set) => set.notes.map((n) => n.code);

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const docsOf = (...data) => data.map((d, i) => ({ id: `k${i}`, data: d }));

  /* -- 1. reading ------------------------------------------------------------------------------------------------------------ */
  {
    const text = m.benchKitsOfWorld({ docs: [], sorts: ['text'], lang: 'en' });
    assert.equal(text.fallback, true, 'a world without bench kits falls back to the originals');
    assert.deepEqual(text.notes, [], `the originals read without notes: ${JSON.stringify(text.notes)}`);
    assert.deepEqual(text.toolbox.categories.map((c) => c.id), ['find', 'group', 'connect', 'beside', 'note']);
    for (const id of ['bench-text#find', 'bench-text#same', 'bench-text#split', 'bench-text#join', 'bench-base#markIn', 'bench-base#give', 'bench-base#noteOn']) assert.ok(text.tools.has(id), id);
    assert.deepEqual(text.marks.get('bench-base#group').options, ['bench-base#give', 'bench-base#noteOn', 'bench-text#split', 'bench-text#join', 'bench-base#remove']);
    const scene = m.benchKitsOfWorld({ docs: [], sorts: ['scene'], lang: 'en' });
    assert.deepEqual(scene.notes, []);
    assert.deepEqual(scene.toolbox.categories.map((c) => c.id), ['parts', 'group', 'connect', 'beside', 'note']);
    assert.ok(scene.series.get('E12').includes(2200) && scene.series.get('E12').includes(2700), 'the series E12 over its decades');

    const foreign = {
      ref: '@lab/own', kind: 'tools',
      tools: [{
        id: 'pick', label: { en: 'Pick', de: 'Wählen', pl: 'Wybierz' }, icon: 'hand', on: ['word'], with: ['word'], when: 'a.count > 0',
        why: { en: 'Touch a word', de: 'Tippe ein Wort an', pl: 'Dotknij słowa' }, keep: false,
        ask: [{ name: 'size', label: 'Size', choose: [{ id: 'small', label: 'small' }, { id: 'large', label: 'large' }] }],
        do: [{ mark: 'a', in: 'size' }], say: 'Picked {size}.', row: 2, layout: { grid: true }
      }, { id: 'odd', do: [{ jump: 'a' }] }]
    };
    const read = m.readBenchKits({ kits: [foreign], lookup: () => null, lang: 'de' });
    const pick = read.tools.get('lab/own#pick');
    assert.equal(pick.label, 'Wählen');
    assert.deepEqual([pick.on, pick.with, pick.when, pick.why, pick.keep, pick.say], [['word'], ['word'], 'a.count > 0', 'Tippe ein Wort an', false, 'Picked {size}.']);
    assert.deepEqual(pick.do, [{ mark: 'a', in: 'size' }]);
    assert.ok(codes(read).includes('layoutKey') && read.notes.some((n) => n.name.includes('row')), 'a key about rows is refused with a note');
    assert.ok(codes(read).includes('unknownStep'), 'a step outside the alphabet is named');
    assert.equal(read.tools.has('lab/own#odd'), false, 'a tool without a step it can do is left out');
    /* every kind of bench kit in one document, as an import brings it */
    const every = { ref: 'every', version: '1', kits: [
      { kind: 'tools', tools: [{ id: 'tap', label: 'Tap', on: ['word'], ask: [{ name: 'who', label: 'Who?', choose: 'groups', new: true }], do: [{ mark: 'a', in: 'who' }] }] },
      { kind: 'toolbox', categories: [{ id: 'main', label: 'Main', nodes: ['tap', { each: 'groups' }] }] },
      { kind: 'marks', marks: [{ id: 'who', label: 'Who', takes: ['word'], options: ['tap'] }] },
      { kind: 'checks', checks: [{ id: 'some', label: 'Something marked', lines: [{ label: 'marked', when: 'members() > 0' }] }] },
      { kind: 'program', statements: [{ id: 'beep', label: 'beep', words: 'beep' }] },
      { ref: 'every-keys', kind: 'calculator', keys: ['7', '8', '+', '='] },
      { kind: 'lab', name: 'A lab', toolbox: 'every', kits: ['every'], params: [{ name: 'main', type: 'text' }], tasks: [{ id: 't1', text: 'Mark who acts in {main.label}.' }] }
    ] };
    const all = m.readBenchKits({ kits: [every], lookup: (n) => m.original(n), lang: 'en' });
    assert.ok(all.tools.has('every#tap') && all.marks.has('every#who') && all.checks.has('every#some') && all.statements.has('every#beep'), JSON.stringify(all.notes));
    assert.deepEqual([all.toolbox.categories.map((c) => c.id), all.labs.has('every'), all.keySets.has('every-keys')], [['main'], true, true]);
    assert.deepEqual(all.marks.get('every#who').options, ['every#tap'], 'a bare name in the same kit is its lasting name');
    const imported = await m.checkImport('knowledge-base', { format: 'recreatio.cogita.course', version: 1, kits: [every] }, {});
    assert.equal(imported.messages.filter((x) => x.level === 'error').length, 0, imported.messages.map((x) => x.text).join('\n'));
    ok('reading: the originals, a foreign tool with every key in another language, rows and unknown steps refused; every kind of kit in one document, also through the import');
  }

  /* -- 2. nearest wins ------------------------------------------------------------------------------------------------------- */
  {
    const base = clone(m.original('bench-base'));
    base.defaults = { ...base.defaults, fit: 0.7, slack: 5 };
    const world = docsOf(base, clone(m.original('bench-text')));
    const layers = [
      { level: 'lab', name: 'lab', defaults: { fit: 0.5, trayMax: 0.3 }, toolbox: { categories: [{ id: 'one', label: 'One', nodes: ['bench-text#find'] }] } },
      { level: 'worksheet', name: 'sheet', defaults: { fit: 0.45 }, toolbox: 'bench-text' },
      { level: 'task', name: 'task', defaults: { fit: 0.4 }, toolbox: { categories: [{ id: 'x', nodes: [] }] } }
    ];
    const all = m.benchKitsOfWorld({ docs: world, kits: ['bench-text'], layers, lang: 'en' });
    assert.deepEqual([all.defaults.fit, all.defaults.trayMax, all.defaults.slack], [0.4, 0.3, 5], 'task → lab → world kit, each number by itself');
    assert.equal(all.toolbox.ref, 'bench-text', 'the worksheet chooses the toolbox over the laboratory');
    assert.ok(codes(all).includes('taskToolbox'), 'a task cannot change the toolbox');
    const noTask = m.benchKitsOfWorld({ docs: world, kits: ['bench-text'], layers: layers.slice(0, 2), lang: 'en' });
    assert.equal(noTask.defaults.fit, 0.45);
    const labOnly = m.benchKitsOfWorld({ docs: world, kits: ['bench-text'], layers: layers.slice(0, 1), lang: 'en' });
    assert.deepEqual([labOnly.defaults.fit, labOnly.toolbox.categories.map((c) => c.id)], [0.5, ['one']]);
    const worldOnly = m.benchKitsOfWorld({ docs: world, kits: ['bench-text'], lang: 'en' });
    assert.equal(worldOnly.defaults.fit, 0.7);
    const bad = m.benchKitsOfWorld({ docs: world, kits: ['bench-text'], layers: [{ level: 'lab', name: 'lab', defaults: { fit: 7, wobble: 1 } }], lang: 'en' });
    assert.ok(codes(bad).includes('badDefault') && codes(bad).includes('unknownDefault') && bad.defaults.fit === 0.7);
    ok('nearest wins: world kit → laboratory → worksheet → task for every default; the toolbox from the worksheet; a task cannot change it');
  }

  /* -- 3. circles, five categories, three levels --------------------------------------------------------------------------- */
  {
    const a = { ref: 'circle-a', kind: 'tools', extend: 'circle-b', tools: [] };
    const b = { ref: 'circle-b', kind: 'tools', extend: 'circle-a', tools: [] };
    const six = { ref: 'six', kind: 'toolbox', categories: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, nodes: ['bench-base#check'] })) };
    const deep = { ref: 'deep', kind: 'toolbox', categories: [{ id: 'a', nodes: [{ id: 'g1', nodes: [{ id: 'g2', nodes: [{ id: 'g3', nodes: ['bench-base#check', 'bench-base#all'] }] }] }] }] };
    const world = docsOf(clone(m.original('bench-base')));
    const lookup = m.worldKitSource([...world, ...docsOf(a, b, six, deep)], false);
    assert.ok(codes(m.readBenchKits({ kits: [a], lookup })).includes('circle'));
    const s6 = m.readBenchKits({ kits: [six], lookup });
    assert.ok(codes(s6).includes('sixCategories') && s6.toolbox.categories.length === 5);
    assert.ok(codes(m.readBenchKits({ kits: [deep], lookup })).includes('fourthLevel'));
    const checked = m.benchKitProblems({ kits: docsOf(a, b, six, deep), world });
    assert.equal(checked.blocking.length, 4, checked.blocking.join(' | ')); // both kits of the circle, the sixth category, the fourth level
    assert.ok(checked.blocking.some((x) => x.includes('circle')) && checked.blocking.some((x) => x.includes('five categories')) && checked.blocking.some((x) => x.includes('fourth level')));
    ok('a circle, a sixth category and a fourth level: noted, and the import stops with a sentence each');
  }

  /* -- 4. a laboratory only narrows --------------------------------------------------------------------------------------- */
  {
    /* a copy under another name and title (a kit is also found by its title) */
    const el = { ...clone(m.original('electronics')), ref: 'el', name: 'Our circuits', basedOn: { kit: 'electronics', version: m.original('electronics').version } };
    const world = docsOf(el, clone(m.original('bench-base')));
    const lookup = m.worldKitSource(world, false);
    const drawing = (w) => ({ size: [400, 300], elements: [{ type: 'world' }], world: { kits: ['el'], things: [], ...w } });
    const changed = m.narrowingProblems(drawing({ extend: [{ kind: 'resistor', model: { equations: ['u = 2*R*i'] } }], rules: { transitions: [{ from: 'a' }] } }), lookup, 'Question 1');
    assert.equal(changed.length, 2, changed.join(' | '));
    assert.ok(changed[0].startsWith('Question 1: a laboratory may only narrow the kit el'), changed[0]);
    assert.deepEqual(m.narrowingProblems(drawing({ extend: [{ kind: 'resistor', label: 'R1', can: { turn: false } }], limit: { battery: { U: { max: 9 } } } }), lookup, 'q'), [], 'words, taking abilities away and limit are allowed');
    assert.deepEqual(m.narrowingProblems({ world: { kits: ['electronics'], rules: { transitions: [{}] } } }, lookup, 'q'), [], 'an old laboratory naming the app kit directly is not concerned');
    const merged = m.mergeKits({ kits: [el], parts: true, limit: { battery: { U: { min: 3, max: 9 } }, resistor: { R: { max: 1000 } }, parts: ['battery', 'resistor'] } }).world;
    const u = merged.kinds.find((k) => k.name === 'battery').props.find((p) => p.name === 'U');
    assert.deepEqual([u.min, u.max], [3, 9], 'the range of a value is narrowed');
    assert.deepEqual(merged.parts.map((p) => p.kind), ['battery', 'resistor'], 'only the kinds the limit names stay in the box');
    assert.ok(merged.parts.find((p) => p.kind === 'resistor').values.every((v) => v <= 1000), 'values above the limit leave the box');
    const wide = m.mergeKits({ kits: [el], limit: { battery: { U: { max: 99 } } } }).world.kinds.find((k) => k.name === 'battery').props.find((p) => p.name === 'U');
    assert.equal(wide.max, 24, 'a limit never widens');
    const imported = m.benchKitProblems({ kits: [], world, drawings: [{ where: 'Question 1', drawing: JSON.stringify(drawing({ actions: [{ name: 'melt' }] })) }] });
    assert.equal(imported.blocking.length, 1, 'the import refuses it');
    ok('a laboratory only narrows: changes refused with a sentence (also in the import), words and `limit` allowed, a limit never widens');
  }

  /* -- 5. take ----------------------------------------------------------------------------------------------------------------- */
  {
    const first = m.takeOriginals([{ take: 'bench-text' }, { take: 'electronics' }], []);
    assert.deepEqual(first.take.map((k) => k.ref), ['bench-base', 'bench-text', 'electronics'], 'what a kit needs comes first');
    assert.deepEqual(first.take.map((k) => k.basedOn.kit), ['bench-base', 'bench-text', 'electronics']);
    assert.equal(first.take[1].basedOn.version, m.original('bench-text').version);
    const again = m.takeOriginals([{ take: 'bench-text' }, { take: 'electronics' }], first.take);
    assert.deepEqual([again.take.length, again.had], [0, ['bench-text', 'electronics']], 'nothing is doubled');
    const named = m.takeOriginals([{ take: 'bench-text', as: 'my-text' }], first.take.slice(0, 1));
    assert.deepEqual(named.take.map((k) => [k.ref, k.basedOn.kit]), [['my-text', 'bench-text']], 'a copy under another name; its base is there already');
    const warnings = [];
    const list = m.takeKits([{ take: 'nothing-like-it' }, { ref: 'own', kind: 'tools', tools: [] }], [], warnings);
    assert.deepEqual([list.length, warnings.length], [1, 1]);
    assert.ok(warnings[0].includes('nothing-like-it') && warnings[0].includes('bench-base'), warnings[0]);
    const copy = first.take[1];
    assert.deepEqual(JSON.stringify(m.readBenchKits({ kits: [copy], lookup: m.worldKitSource(docsOf(...first.take), false) }).toolbox.categories.map((c) => c.id)), JSON.stringify(['find', 'group', 'connect', 'beside', 'note']));
    /* the calculator's key sets are originals too (package CALC): taken as a copy, read as a key set of the world */
    const keys = m.takeOriginals([{ take: 'school' }], []);
    assert.deepEqual(keys.take.map((k) => [k.ref, k.kind, k.basedOn.kit, k.basedOn.version]), [['school', 'calculator', 'school', String(m.original('school').version)]]);
    assert.ok(m.readBenchKits({ kits: keys.take, lookup: () => null }).keySets.has('school'), 'the copy is the key set of the world');
    const keyImport = await m.checkImport('knowledge-base', { format: 'recreatio.cogita.course', version: 1, kits: [{ take: 'school' }] }, {});
    assert.equal(keyImport.messages.filter((x) => x.level === 'error').length, 0, keyImport.messages.map((x) => x.text).join('\n'));
    ok('take: copies with basedOn and version, needs first, nothing doubled, under another name, an unknown original named; a key set of the calculator too');
  }

  /* -- 6. a newer original ------------------------------------------------------------------------------------------------ */
  {
    const old = { ...clone(m.original('bench-text')), basedOn: { kit: 'bench-text', version: '2020-01-01' } };
    const own = old.kits.find((k) => k.kind === 'tools');
    own.tools = own.tools.filter((x) => x.id !== 'split');
    const newer = m.newerOriginals(docsOf(old));
    assert.equal(newer.length, 1);
    assert.deepEqual([newer[0].kit, newer[0].was, newer[0].now], ['bench-text', '2020-01-01', m.original('bench-text').version]);
    assert.ok(newer[0].changes.some((c) => c.key.includes('split')), JSON.stringify(newer[0].changes.map((c) => c.key)));
    const checked = m.benchKitProblems({ kits: docsOf(old), world: docsOf(clone(m.original('bench-base'))) });
    assert.ok(checked.warnings.some((w) => w.includes('2020-01-01') && w.includes('Nothing is taken over')), checked.warnings.join(' | '));
    assert.equal(own.tools.some((x) => x.id === 'split'), false, 'the copy stays as it is');
    ok('a newer original is reported with what changed, never taken over');
  }

  /* -- 7. trials ---------------------------------------------------------------------------------------------------------------- */
  {
    const lookup = (n) => m.original(n);
    m.registerMakers(lookup);
    const all = ['bench-base', 'bench-text', 'bench-scene', 'bench-program', 'program-base'].flatMap((n) => m.runKitTrials(m.original(n), lookup, 'en'));
    assert.ok(all.length >= 8 && all.every((x) => x.ok === true), JSON.stringify(all.filter((x) => x.ok !== true)));
    assert.deepEqual([...new Set(all.map((x) => x.sort))].sort(), ['program', 'scene', 'text']);
    assert.equal(all.filter((x) => x.kit === 'bench-base').length, 3, 'the base trial on every sort with a maker (text, scene, program)');
    assert.deepEqual(all.filter((x) => x.kit === 'program-base').map((x) => x.name), ["Waiting goes with the scene's time", 'A loop without waiting is stopped']);
    /* a program kit's runs wait for a run: the program package runs them (`programRun.kitTrials`), one result each */
    const counting = { ...clone(m.original('program-base')), ref: 'counting', trials: [
      { name: 'needs a kit that is not there', on: 'program', kits: ['nowhere'], do: [{ tool: 'bench-program#block' }] }
    ], runs: [
      { name: 'ends at 1', table: [{ name: 'x', value: 0 }], lines: [{ st: 'counting#set', v: { target: 'x', value: 1 } }], seconds: 2, expect: { end: { x: 1 } } },
      { name: 'wrong end', table: [{ name: 'x', value: 0 }], lines: [{ st: 'counting#set', v: { target: 'x', value: 1 } }], seconds: 2, expect: { end: { x: 5 } } }
    ] };
    const c = m.runKitTrials(counting, lookup, 'en');
    assert.deepEqual(c.map((x) => [x.name, x.sort, x.ok]), [['ends at 1', 'program', true], ['wrong end', 'program', false], ['needs a kit that is not there', '', false]]);
    assert.equal(c[1].why, 'x = 1 ≠ 5');
    assert.equal(c[2].why, 'the trial reads the kit nowhere, which is not in this world.');
    const odd = m.runKitTrials({ ref: 'odd', kind: 'tools', tools: [], runs: [{ name: 'a run' }] }, lookup, 'en');
    assert.deepEqual(odd.map((x) => [x.sort, x.ok, x.why]), [['tools', null, 'the runs of a kit of the kind "tools" cannot be run here.']]);
    /* the tools of a program bench (fallback: bench-program and program-base), each tried on the sample program */
    const pk = m.benchKitsOfWorld({ docs: [], sorts: ['program'], lang: 'en' });
    assert.ok(pk.statements.has('program-base#wait'), 'a program bench without kits falls back to the base statements too');
    const program = m.makerOf('program').make(m.sampleOf('program', pk), pk);
    const tries = m.tryTools(pk, [program]);
    program.dispose?.();
    assert.ok(tries.length >= 9 && tries.every((x) => x.ran && x.undo), JSON.stringify(tries.filter((x) => !x.ran || !x.undo)));
    assert.ok(['bench-program#up', 'bench-program#down', 'bench-base#give', 'bench-base#remove'].every((n) => tries.some((x) => x.tool === n)));
    const foreign = {
      ref: 'trialled', kind: 'tools', extend: 'bench-base', tools: [],
      trials: [
        { name: 'two groups', on: 'text', do: [{ tool: 'bench-base#markIn', new: 'who' }, { tool: 'bench-base#markIn', new: 'who' }], expect: 'len(groups()) == 2', undo: true },
        { name: 'wrong', on: 'text', do: [{ tool: 'bench-base#markIn', new: 'who' }], expect: 'members() == 5' },
        { name: 'no such tool', on: 'text', do: [{ tool: 'fly' }] }
      ]
    };
    const r = m.runKitTrials(foreign, lookup, 'en');
    assert.deepEqual(r.map((x) => x.ok), [true, false, false]);
    assert.equal(r[1].why, 'this did not come out: members() == 5');
    assert.equal(r[2].why, 'no tool is called fly.');
    const sceneRun = { ref: 'runs', kinds: [], trials: [{ name: 'a scene', on: { world: { kits: ['electronics'], things: [{ id: 'b', kind: 'battery', x: 50, y: 50 }] } }, seconds: 1, expect: 'b.U > 4' }] };
    const s = m.runKitTrials(sceneRun, lookup, 'en');
    assert.deepEqual(s.map((x) => x.ok), [true], JSON.stringify(s));
    ok('trials: the originals pass on text, scene and program, a program kit\'s runs too; a failing trial or run says why; a scene trial runs; every tool of a program bench works on the sample');
  }

  /* -- 8. a change of a world kit, replayed --------------------------------------------------------------------------------- */
  {
    const blinker = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/scenes/blinker.json'), 'utf8'));
    const q = clone(blinker.questions[4]);
    q.drawing.world.kits = ['el'];
    const el = { ...clone(m.original('electronics')), ref: 'el', basedOn: { kit: 'electronics', version: '1' } };
    const lookup = m.worldKitSource(docsOf(el), false);
    const labs = [{ name: 'Blinker', drawing: q.drawing, sceneTask: q.sceneTask, data: q }, { name: 'Other', drawing: { world: { kits: ['electronics'] } }, sceneTask: q.sceneTask }];
    const same = m.replayWorld(el, labs, lookup);
    assert.deepEqual(same.map((x) => [x.lab, x.ok]), [['Blinker', true]], JSON.stringify(same));
    const changed = clone(el);
    changed.kinds.find((k) => k.name === 'resistor').model.equations = ['(burnt ? i - u/1e9 : u - 10*R*i) = 0'];
    const broken = m.replayWorld(changed, labs, lookup);
    assert.deepEqual(broken.map((x) => [x.lab, x.ok]), [['Blinker', false]]);
    assert.ok(broken[0].why.length > 0, 'it says why');
    ok('a change of a world kit: the laboratory that uses it is run again — the copy as it was solves, the changed one is named');
  }

  /* -- 9. the import check end to end --------------------------------------------------------------------------------------- */
  {
    const doc = {
      format: 'recreatio.cogita.course', version: 1,
      kits: [{ take: 'bench-text' }, { take: 'bench-text' }, { ref: '@lab/box', kind: 'toolbox', extend: 'bench-text', categories: [] }],
      worksheets: [{ ref: '@ws/one', name: 'One', use: '@lab/nowhere', params: {} }]
    };
    const r = await m.checkImport('knowledge-base', doc, {});
    const texts = r.messages.map((x) => `${x.level}: ${x.text}`);
    assert.equal(r.ok, false, texts.join('\n'));
    assert.ok(texts.some((x) => x.startsWith('error: Worksheet') && x.includes('lab/nowhere')), texts.join('\n'));
    assert.ok(texts.some((x) => x.includes('bench-text is already in this world')), 'the same original twice is taken once');
    const good = await m.checkImport('knowledge-base', { format: 'recreatio.cogita.course', version: 1, kits: [{ take: 'bench-text' }] }, {});
    const goodTexts = good.messages.map((x) => `${x.level}: ${x.text}`);
    assert.equal(good.messages.filter((x) => x.level === 'error').length, 0, goodTexts.join('\n'));
    assert.ok(good.changes.join(' ').length > 0, 'the copies are planned');
    ok('the import check: take once, an unknown lab stops the import, the originals pass');
  }

  /* -- 10. the import dialog's review in the browser (`cogita/kitReview.ts`, drawn by KitReviewSection) ---------------------- */
  {
    const blinker = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/scenes/blinker.json'), 'utf8'));
    const q = clone(blinker.questions[4]);
    q.drawing.world.kits = ['el'];
    const el = { ...clone(m.original('electronics')), ref: 'el', basedOn: { kit: 'electronics', version: '1' } };
    const taken = m.takeOriginals([{ take: 'bench-text' }], []).take;
    const world = [{ id: 'k-el', data: el }, ...taken.map((d, i) => ({ id: `k-t${i}`, data: d }))];
    const lib = { docs: (kind) => (kind === 'kit' ? world : []), entities: () => [{ id: 'q-blinker', data: q }] };
    const textOf = (label, line) => ({ label, drawing: { size: [480, 320], elements: [{ type: 'world' }], world: { texts: [{ id: 'main', loc: '1', label, verses: [{ loc: '1', text: line }] }] } } });
    const labDoc = { ref: 'lab/compare', kind: 'lab', version: '1', name: 'Who acts?', toolbox: 'bench-text', kits: ['bench-text'], params: [{ name: 'main', type: 'text' }], tasks: [{ id: 'who', text: 'Who acts in {main.label}?' }] };
    const sheet = { ref: 'ws/bells', name: 'Bells', use: 'lab/compare', params: { main: textOf('The bells', 'The bell rang and the boy ran.') } };
    const trialled = { ref: 'trialled', kind: 'tools', extend: 'bench-base', tools: [], trials: [
      { name: 'two groups', on: 'text', do: [{ tool: 'bench-base#markIn', new: 'who' }, { tool: 'bench-base#markIn', new: 'who' }], expect: 'len(groups()) == 2', undo: true }
    ] };
    const review = (elNow) => m.reviewKits(lib, { entities: [], docs: [
      { kind: 'kit', id: 'k-el', data: elNow, isNew: false },
      { kind: 'kit', id: 'k-lab', data: labDoc, isNew: true },
      { kind: 'kit', id: 'k-tr', data: trialled, isNew: true },
      { kind: 'worksheet', id: 'w-bells', data: sheet, isNew: true }
    ] });
    const broken = clone(el);
    broken.kinds.find((k) => k.name === 'resistor').model.equations = ['(burnt ? i - u/1e9 : u - 10*R*i) = 0'];
    const r = review(broken);
    assert.deepEqual(r.trials.filter((x) => x.kit === 'trialled').map((x) => x.ok), [true], JSON.stringify(r.trials));
    const bells = r.tries.find((x) => x.where === 'Bells');
    assert.ok(bells !== undefined && bells.tries.length >= 8, JSON.stringify(r.tries.map((x) => x.where)));
    assert.ok(bells.tries.filter((x) => x.ran && x.undo).length >= 7, JSON.stringify(bells.tries.filter((x) => !x.ran)));
    assert.ok(bells.tries.every((x) => x.undo), 'every try is undone');
    assert.equal(r.tries.some((x) => x.where === 'lab/compare'), false, 'a lab tried on its worksheet is not tried again on the samples');
    assert.deepEqual(r.replays.map((x) => [x.kit, x.labs.map((l) => l.ok)]), [['el', [false]]], JSON.stringify(r.replays));
    assert.ok(r.replays[0].labs[0].lab.startsWith('Wybierz z pudełka'), 'the laboratory is named by its question');
    const harmless = { ...clone(el), about: 'a new sentence about the kit' };
    assert.deepEqual(review(harmless).replays.map((x) => [x.kit, x.labs.map((l) => l.ok)]), [['el', [true]]], 'a change that breaks nothing: the laboratory still solves');
    assert.deepEqual(review(clone(el)).replays, [], 'an unchanged kit is not replayed');
    ok('the import dialog\'s review: trials of the kits that come in, every tool tried on a worksheet\'s own text, a changed world kit replayed on the question that uses it');
  }

  /* -- 11. what is offered on the things of the objects is kit data -------------------------------------------------------- */
  {
    const lookup = (n) => m.original(n);
    m.registerMakers(lookup);
    /* a text bench offers what bench-text says (its `text` part), never the text model's defaults — emptied here */
    const saved = { ...m.TEXT_OPTIONS_DEFAULT };
    for (const k of Object.keys(saved)) m.TEXT_OPTIONS_DEFAULT[k] = [];
    try {
      const tk = m.benchKitsOfWorld({ docs: [], sorts: ['text'], lang: 'en' });
      const sample = m.sampleOf('text', tk);
      const look = (o) => { const at = (a, b) => ({ object: o.id, at: { t: 'one', a, b } }); return [o.options(at(0, 0)), o.options(at(0, 1)), o.options(at(0, 7))]; };
      const plain = m.makerOf('text').make(sample, tk);
      assert.deepEqual(look(plain), [['markIn', 'same', 'noteOn'], ['markIn', 'noteOn'], ['markIn', 'noteOn']], 'a word, a piece, a verse');
      plain.dispose?.();
      const ownKit = { ref: 'own-text', kind: 'text', options: { word: ['noteOn'] } };
      const owned = m.makerOf('text').make({ ...sample, world: { ...sample.world, kits: [ownKit] } }, tk);
      assert.deepEqual(look(owned), [['noteOn'], ['markIn', 'noteOn'], ['markIn', 'noteOn']], 'the world\'s own text kit names first, the bench fills in the rest');
      owned.dispose?.();
    } finally { Object.assign(m.TEXT_OPTIONS_DEFAULT, saved); }
    /* a scene: a kind that can be damaged is renewed; a value the box offers is a tool that steps through the values of the box */
    const sk = m.readBenchKits({ kits: ['bench-scene', 'electronics'], lookup, lang: 'en' });
    for (const kind of ['resistor', 'capacitor', 'led', 'lamp', 'transistor']) assert.ok(sk.options.get(kind).includes('bench-scene#renew'), `${kind}: ${sk.options.get(kind)}`);
    for (const kind of ['battery', 'switch', 'coil']) assert.ok(!sk.options.get(kind).includes('bench-scene#renew'), `${kind}: ${sk.options.get(kind)}`);
    assert.deepEqual(sk.options.get('resistor'), ['bench-scene#turn', 'bench-base#noteOn', 'bench-scene#renew', 'bench-scene#toBox']);
    const rv = sk.tools.get('bench-scene#value.resistor.R');
    assert.ok(rv !== undefined && rv.on.includes('resistor') && rv.ask[0].from === 'box_resistor_R' && rv.ask[0].unit === 'Ω', JSON.stringify(rv));
    assert.deepEqual(rv.do, [{ set: { 'a.R': 'v' } }]);
    assert.deepEqual(sk.series.get('box_resistor_R').slice(0, 4), [10, 12, 15, 18]);
    assert.equal(sk.series.get('box_resistor_R').length, 60, '12 values × 5 factors');
    assert.equal(sk.tools.has('bench-scene#value.battery.U'), true, 'a value its can.edit sets keeps its own tool');
    assert.equal(sk.tools.get('bench-scene#value.battery.U').ask[0].from, undefined);
    assert.deepEqual(sk.tools.get('bench-scene#value.battery.U').do, [{ set: { 'a.U': 'v' } }], 'a parameter in a key is filled in too');
    assert.equal(sk.tools.get('bench-scene#value.battery.U').ask[0].value, 'a.U');
    const world =m.readBenchKits({ kits: ['bench-scene', 'electronics'], lookup, lang: 'en', scenes: [{ kinds: [], parts: [{ kind: 'resistor', prop: 'R', values: [10, 22], times: [100] }] }] });
    assert.deepEqual(world.series.get('box_resistor_R'), [1000, 2200], 'the box of the scene world wins over the kit\'s');
    assert.deepEqual([world.tools.get('bench-scene#value.resistor.R').ask[0].min, world.tools.get('bench-scene#value.resistor.R').ask[0].max], [1000, 2200]);
    assert.deepEqual(codes(sk).filter((c) => c === 'badTemplate' || c === 'unknownTool'), []);
    ok('what is offered is kit data: a text bench without the text model\'s defaults (the world\'s own kit first); a scene kind that can be damaged is renewed; a value of the box steps through the box');
  }

  /* -- 12. V10 in the dialog: the samples of a laboratory question that comes in, replayed through the grader ---------------- */
  {
    /* a neutral text written for this check: the smith (three places) and the farmer (two) */
    const verses = [
      { loc: 'S 1', text: 'The smith opened the forge at dawn.' },
      { loc: 'S 2', text: 'A farmer brought his horse to the smith.' },
      { loc: 'S 3', text: 'The smith shod the horse and the farmer paid.' }
    ];
    const targets = {
      smith: { label: 'Smith', places: [{ id: 's1', text: 'tx', loc: 'S 1', words: [1, 2] }, { id: 's2', text: 'tx', loc: 'S 3', words: [1, 2] }, { id: 's3', text: 'tx', loc: 'S 2', words: [7, 8] }] },
      farmer: { label: 'Farmer', places: [{ id: 'f1', text: 'tx', loc: 'S 2', words: [1, 2] }, { id: 'f2', text: 'tx', loc: 'S 3', words: [7, 8] }] }
    };
    const seg = (loc, words, cat) => ({ text: 'tx', loc, words, cat });
    const all = [seg('S 1', [1, 2], 'sm'), seg('S 3', [1, 2], 'sm'), seg('S 2', [7, 8], 'sm'), seg('S 2', [1, 2], 'fa'), seg('S 3', [7, 8], 'fa')];
    const half = [seg('S 1', [1, 2], 'sm')];
    const task = (over = {}) => ({
      kind: 'build', targets, goal: [{ id: 'groups', when: 'count(groups()) >= 2', label: 'Two groups' }],
      check: [{ use: 'every-place', params: { of: 'smith' }, points: 2, id: 'smith' }, { use: 'every-place', params: { of: 'farmer' }, points: 2, id: 'farmer' }],
      solved: { text: { segments: all } },
      samples: [{ name: 'exact', text: { segments: all }, expect: { smith: 'right', farmer: 'right' } }, { name: 'half', text: { segments: half }, expect: { smith: 'close', farmer: 'not yet' } }],
      ...over
    });
    const question = (sceneTask) => ({
      id: 'q-forge', kinds: ['question'], isNew: true,
      data: { form: 'interactive', prompt: 'Who works at the forge?', drawing: { size: [360, 640], elements: [{ type: 'world' }], world: { texts: [{ id: 'tx', loc: 'S 1-3', label: 'The forge (test)', verses }] } }, sceneTask }
    });
    const lib = { docs: () => [], entities: () => [], namedGraphic: () => null, kit: () => null };
    const review = (q) => m.reviewKits(lib, { docs: [], entities: [q] });
    assert.equal(m.reviewWanted({ docs: [], entities: [question(task())] }), true, 'a question judged line by line is reviewed');
    const plain = review(question(task()));
    assert.deepEqual(plain.samples.map((x) => [x.lab, x.count, x.fails]), [['Who works at the forge?', 2, []]], JSON.stringify(plain.samples));
    assert.deepEqual(plain.samples[0].advice, [m.t('benchVerdict.samples.noNearSample', { name: 'farmer', detail: '' })], 'a target without a nearly right sample is advice');
    const wrong = review(question(task({ samples: [{ name: 'half', text: { segments: half }, expect: { smith: 'right' } }] })));
    assert.ok(wrong.samples[0].fails.includes(m.t('benchVerdict.samples.mismatch', { name: 'half', detail: 'smith: right ≠ close' })), JSON.stringify(wrong.samples));
    const short = review(question(task({ solved: { text: { segments: half } } })));
    const shortHead = m.t('benchVerdict.samples.solvedNotFull', { name: 'solved', detail: '' }).split('(')[0].trim();
    assert.ok(short.samples[0].fails.some((f) => f.startsWith(shortHead)), JSON.stringify(short.samples));
    const unknown = review(question(task({ check: [{ use: 'nowhere#at-all' }] })));
    assert.ok(unknown.samples[0].fails.includes(m.t('benchKits.dialog.checkUnknown', { name: 'nowhere#at-all' })), JSON.stringify(unknown.samples));
    /* an old question (not judged line by line) has no samples to replay: the dialog leaves it alone */
    const old = question({ kind: 'point', answer: ['r1'] });
    assert.equal(m.reviewWanted({ docs: [], entities: [old] }), false);
    assert.deepEqual(review(old).samples, []);
    ok('V10 in the dialog: the samples of a question that comes in are replayed — a mismatch, a solution short of the full score and an unknown constraint are named; a target without a nearly right sample is advice');
  }

  /* -- 13. the calculator's one line is advice: never a warning, never blocking ----------------------------------------------- */
  {
    const q = (i, data) => ({ kind: 'question', ref: `@kits-advice/q${i}`, data: { prompt: `Question ${i}`, ...data } });
    const doc = { format: 'recreatio.cogita.course', version: 1, entities: [q(1, { form: 'number', answers: ['12'] }), q(2, { form: 'number', answers: ['3'] })] };
    const line = m.t('calculator.check.unsaid', { count: 2 });
    const raw = await m.checkKnowledge(doc);
    assert.deepEqual(raw.advice, [line], JSON.stringify(raw));
    assert.equal((raw.warnings ?? []).includes(line), false, 'never a warning');
    const done = await m.checkImport('knowledge-base', doc, {});
    assert.deepEqual(done.groups.filter((g) => g.level === 'advice').map((g) => g.text), [line]);
    assert.equal(done.messages.some((x) => x.level === 'warning' && x.text === line), false);
    const said = await m.checkKnowledge({ ...doc, entities: doc.entities.map((e) => ({ ...e, data: { ...e.data, calculator: true } })) });
    assert.equal(said.advice, undefined, 'a question that says it: no advice');
    const f = m.finishCheck('x', { warnings: ['w'], advice: ['a', 'a'] });
    assert.deepEqual([f.ok, f.groups.map((g) => [g.level, g.count])], [true, [['warning', 1], ['advice', 2]]]);
    ok('the calculator\'s one line is advice in the import check: its own level and group, never a warning, never blocking; gone where the question says it');
  }

  /* -- 14. the entries of the toolbox's `each` nodes are tried too, as the tray runs them ------------------------------------ */
  {
    const lookup = (n) => m.original(n);
    m.registerMakers(lookup);
    const isEach = (x) => x.tool.startsWith('each:');
    /* a scene: its box (stock), what it measures (layers), its wires (link kinds), the group the first mark made */
    const sk = m.benchKitsOfWorld({ docs: [], sorts: ['scene'], lang: 'en' });
    const scene = m.makerOf('scene').make(m.sampleOf('scene', sk), sk);
    const was = JSON.stringify(scene.snapshot());
    const st = m.tryTools(sk, [scene]).filter(isEach);
    for (const kind of ['groups', 'linkKinds', 'layers', 'stock']) assert.ok(st.some((x) => x.tool.startsWith(`each:${kind}:`)), `${kind}: ${JSON.stringify(st.map((x) => x.tool))}`);
    assert.ok(st.every((x) => x.why === '' && x.ran && x.undo), JSON.stringify(st.filter((x) => x.why !== '')));
    assert.deepEqual(st.filter((x) => x.tool.startsWith('each:stock:')).map((x) => [x.tool, x.places]), [['each:stock:part:0', null], ['each:stock:part:1', null]], 'both parts of the box, laid by the scene itself');
    assert.equal(st.find((x) => x.tool.startsWith('each:stock:')).label, 'Resistor (Parts)', 'named as the tray names it, with its category');
    assert.ok(st.find((x) => x.tool === 'each:groups:g1').places > 0 && st.find((x) => x.tool.startsWith('each:linkKinds:')).places > 1);
    assert.equal(JSON.stringify(scene.snapshot()), was, 'the scene is as it came');
    scene.dispose?.();
    /* the cell of the fixtures (a labelling task): its six name cards are tried on the blanks the scene names (WB-SCENE-15) */
    const cellDoc = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/scenes/cell.json'), 'utf8'));
    const cell = m.makerOf('scene').make({ drawing: cellDoc.questions[1].drawing }, sk);
    const cellWas = JSON.stringify(cell.snapshot());
    const ct = m.tryTools(sk, [cell]).filter((x) => x.tool.startsWith('each:stock:card:'));
    assert.equal(ct.length, 6, JSON.stringify(ct.map((x) => x.tool)));
    assert.ok(ct.every((x) => x.why === '' && x.ran && x.undo), JSON.stringify(ct.filter((x) => x.why !== '' || !x.ran)));
    assert.equal(JSON.stringify(cell.snapshot()), cellWas, 'the cell is as it came');
    cell.dispose?.();
    /* a text whose own kit offers a link kind and a rule layer: the three entries, in the order of the toolbox */
    const tk = m.benchKitsOfWorld({ docs: [], sorts: ['text'], lang: 'en' });
    const sample = m.sampleOf('text', tk);
    const own = { ref: 'each-text', kind: 'text', linkKinds: [{ id: 'same', label: 'The same one' }], ruleLayers: [{ id: 'shared', label: 'Shared words', rule: 'sharedWordsAcrossLink' }] };
    const text = m.makerOf('text').make({ ...sample, world: { ...sample.world, kits: [own] } }, tk);
    const textWas = JSON.stringify(text.snapshot());
    const tt = m.tryTools(tk, [text]).filter(isEach);
    assert.deepEqual(tt.map((x) => [x.tool, x.label, x.why]), [['each:layers:shared', 'Shared words (Find)', ''], ['each:groups:g1', 'Group 1 (Group)', ''], ['each:linkKinds:same', 'The same one (Connect)', '']]);
    assert.ok(tt.every((x) => x.ran && x.undo));
    assert.deepEqual([tt[0].places, tt[1].places > 0, tt[2].places > 1], [null, true, true], 'a layer on the bench itself; a group and a link at places of the text');
    assert.equal(JSON.stringify(text.snapshot()), textWas, 'no mark and no link stays');
    text.dispose?.();
    /* a text without link kinds or layers: only the group's entry — nothing that is not offered is tried */
    const plain = m.makerOf('text').make(sample, tk);
    assert.deepEqual(m.tryTools(tk, [plain]).filter(isEach).map((x) => x.tool), ['each:groups:g1']);
    /* WB-0-24 (Z6, seen in the import dialog): on the sample text no tool of the text bench fails — Split needs a mark of more than one
       word and the trial's first mark is one word: not tried, with the kit's own sentence, never "found nothing to work on" */
    const every = m.tryTools(tk, [plain]);
    assert.deepEqual(every.filter((x) => x.why !== '').map((x) => [x.tool, x.why]), [], 'no tool of the text bench fails on the sample');
    const split = every.find((x) => x.tool.endsWith('#split'));
    assert.deepEqual([split?.idle, split?.wait, split?.places], [true, 'A piece of one word cannot be split.', 0], JSON.stringify(split));
    plain.dispose?.();
    /* a program: every statement of the blocks is inserted (at the end) and taken back */
    const pk = m.benchKitsOfWorld({ docs: [], sorts: ['program'], lang: 'en' });
    const program = m.makerOf('program').make(m.sampleOf('program', pk), pk);
    const pt = m.tryTools(pk, [program]).filter(isEach);
    const stock = pt.filter((x) => x.tool.startsWith('each:stock:'));
    assert.ok(stock.length === Math.min(12, program.stock().length) && stock.length >= 5, JSON.stringify(pt.map((x) => x.tool)));
    assert.ok(pt.every((x) => x.why === '' && x.ran && x.undo), JSON.stringify(pt.filter((x) => x.why !== '')));
    program.dispose?.();
    ok('the toolbox\'s `each` entries are tried too: a group, a link kind, a layer and a stock item on a scene, the six name cards of the cell on its blanks, a text kit\'s link kind and rule layer in the order of the toolbox, every statement of a program — each runs and is undone');
  }

  /* -- 15. K15: a changed kit of the world — the samples of the base's questions that use it, before and after ---------------- */
  {
    /* a neutral text written for this check: the smith (three places) and the subjects of the sentences (three places, two of them the
       smith's): the two groups lie over each other only where the text kit lets pieces of two groups overlap */
    const verses = [
      { loc: 'S 1', text: 'The smith opened the forge at dawn.' },
      { loc: 'S 2', text: 'A farmer brought his horse to the smith.' },
      { loc: 'S 3', text: 'The smith shod the horse and the farmer paid.' }
    ];
    const targets = {
      smith: { label: 'Smith', places: [{ id: 's1', text: 'tx', loc: 'S 1', words: [1, 2] }, { id: 's2', text: 'tx', loc: 'S 3', words: [1, 2] }, { id: 's3', text: 'tx', loc: 'S 2', words: [7, 8] }] },
      subject: { label: 'Subject', places: [{ id: 'u1', text: 'tx', loc: 'S 1', words: [1, 2] }, { id: 'u2', text: 'tx', loc: 'S 2', words: [1, 2] }, { id: 'u3', text: 'tx', loc: 'S 3', words: [1, 2] }] }
    };
    const seg = (loc, words, cat) => ({ text: 'tx', loc, words, cat });
    const all = [seg('S 1', [1, 2], 'sm'), seg('S 3', [1, 2], 'sm'), seg('S 2', [7, 8], 'sm'), seg('S 1', [1, 2], 'su'), seg('S 2', [1, 2], 'su'), seg('S 3', [1, 2], 'su')];
    const sceneTask = {
      kind: 'build', targets, goal: [{ id: 'groups', when: 'count(groups()) >= 2', label: 'Two groups' }],
      check: [{ use: 'every-place', params: { of: 'smith' }, points: 2, id: 'smith' }, { use: 'every-place', params: { of: 'subject' }, points: 2, id: 'subject' }],
      solved: { text: { segments: all } },
      /* `half` fails already with the kit as it was (it expects too much): never named as something the change did */
      samples: [{ name: 'exact', text: { segments: all }, expect: { smith: 'right', subject: 'right' } }, { name: 'half', text: { segments: [seg('S 2', [1, 2], 'su')] }, expect: { subject: 'right' } }]
    };
    const prompt = 'Mark the smith and the subjects.';
    const q = { id: 'q-forge-k15', data: { form: 'interactive', prompt, drawing: { size: [360, 640], elements: [{ type: 'world' }], world: { kits: ['forge-text'], texts: [{ id: 'tx', loc: 'S 1-3', label: 'The forge (test)', verses }] } }, sceneTask } };
    const kit = { ref: 'forge-text', kind: 'text', overlap: true };
    const lib = { docs: (kind) => (kind === 'kit' ? [{ id: 'k-forge', data: kit }] : []), entities: () => [q], namedGraphic: () => null, kit: () => null };
    const review = (now) => m.reviewKits(lib, { entities: [], docs: [{ kind: 'kit', id: 'k-forge', data: now, isNew: false }] });
    const old = m.t('benchVerdict.samples.mismatch', { name: 'half', detail: 'subject: right ≠ close' });
    const fresh = m.t('benchVerdict.samples.mismatch', { name: 'exact', detail: 'smith: right ≠ close' });
    /* the same question judged directly, with the kit as it was: `half` fails, `exact` does not */
    const asItWas = m.reviewKits({ ...lib, entities: () => [] }, { docs: [], entities: [{ ...q, kinds: ['question'], data: { ...q.data, drawing: { ...q.data.drawing, world: { ...q.data.drawing.world, kits: [kit] } } } }] });
    assert.deepEqual(asItWas.samples.map((x) => [x.count, x.fails]), [[2, [old]]], JSON.stringify(asItWas.samples));
    /* a change that leaves the verdicts as they were: still solved, and the old failure is not put on the change */
    const harmless = review({ ...kit, about: 'Pieces of two groups may lie over each other.' });
    assert.deepEqual(harmless.replays.map((x) => [x.kit, x.labs.map((l) => [l.lab, l.ok])]), [['forge-text', [[prompt, true]]]], JSON.stringify(harmless.replays));
    assert.equal(harmless.replays[0].labs[0].why.includes(old), false, harmless.replays[0].labs[0].why);
    /* a change that takes the overlap away: the smith loses the two places the subjects take — `exact` now fails, and only that is new */
    const broken = review({ ...kit, overlap: false });
    const why = broken.replays[0]?.labs[0]?.why ?? '';
    assert.deepEqual(broken.replays.map((x) => [x.kit, x.labs.map((l) => [l.lab, l.ok])]), [['forge-text', [[prompt, false]]]], JSON.stringify(broken.replays));
    assert.ok(why.includes(fresh), why);
    assert.equal(why.includes(old), false, `a failure the kit as it was had already is not named again: ${why}`);
    assert.deepEqual(review(clone(kit)).replays, [], 'an unchanged kit is not replayed');
    ok('K15 with samples: a changed kit of the world — a sample that the change breaks is named, a sample that failed already is not; a harmless change still solves');
  }

  console.log(`\napp-bench-kits-check: ${passed} passed`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
