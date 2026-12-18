/**
 * TASKS ON A SCENE AND THE SCENE IN THE EXPLANATION (2026-12-18, Part C5 / C4.8 / C6) — pure, without a browser.
 *
 *   1. The five fixtures (scripts/fixtures/scenes/*.json): parse as drawings, read their questions, run their kernels
 *      (the bridge's middle current passes zero and changes sign; "+ 9 miesięcy" across a year), and have no layout
 *      problems (drawingLayout / recreatioDrawingCheck, every step, phone) and no problems in the import check.
 *   2. Each task kind graded by the STATE: point, find the error, label, order (also a ring: any rotation), connect (a
 *      computed goal — an alternative correct circuit is accepted, wrong ones rejected — and a set of edges with signs).
 *   3. The author's solution passes its own grader (`solutionGiven`), and `drawingReport` says so.
 *   4. The explanation: `explainScene` — which ids differ, side by side only where there is something to compare.
 *
 *   node scripts/app-scene-tasks-check.mjs
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-scene-tasks-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { drawingOf } from '${app}pages/motion/drawing';
export { Program } from '${app}pages/motion/liveRun';
export { readShot } from '${app}pages/motion/liveThings';
export * as task from '${app}pages/motion/scene/task';
export { checkInteractive, interactiveSpec, interactiveExpected, stripInteractive, givenValuesText } from '${app}cogita/interactive';
export { drawingReport, interactiveImportWarnings } from '${app}cogita/interactiveCheck';
export { readSceneTask, solutionGiven, sceneGivenOf } from '${app}cogita/sceneTask';
export { questionCard } from '${app}cogita/cards';
export { resolveQuestionGraphic, planGraphicLookup, questionGraphicRef } from '${app}cogita/questionGraphic';
export { explainScene } from '${app}cogita/sceneExplain';
export { layoutDrawing, layoutWarnings } from '${app}pages/motion/drawingLayout';
export { recreatioDrawingCheck } from '${app}importCheck/server';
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
const near = (a, b, eps, label) => assert.ok(Math.abs(a - b) <= eps, `${label}: ${a} vs ${b} (±${eps})`);
const seeded = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const num = (v) => (typeof v === 'number' ? v : Number(v));

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const load = async (name) => JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/scenes', `${name}.json`), 'utf8'));
  const F = { circuit: await load('circuit'), calvin: await load('calvin'), rocks: await load('rocks'), cell: await load('cell'), christmas: await load('christmas') };
  const spec = (q) => m.interactiveSpec(q, seeded(7));
  const given = (program, extra = {}) => ({ vars: program.snapshot(), ...(program.worldSnapshot() === null ? {} : { world: JSON.parse(JSON.stringify(program.worldSnapshot())) }), scene: m.sceneGivenOf(program) ?? { tapped: null, cards: {} }, ...extra });
  const live = (q) => m.drawingOf(q.drawing).live;
  const fresh = (q) => { const p = new m.Program(live(q)); p.settle(); return p; };
  const check = (q, g) => m.checkInteractive(spec(q), g);

  /* -- 1. the fixtures ------------------------------------------------------------------------------------------------- */
  for (const [name, doc] of Object.entries(F)) {
    for (const [key, scene] of Object.entries(doc.scenes)) {
      const d = m.drawingOf(scene);
      assert.ok(d?.live?.world?.scene, `${name}/${key}: a scene`);
    }
    for (const q of doc.questions) {
      const s = spec(q);
      assert.ok(s !== null && s.sceneTask !== undefined, `${name}: a question with a task`);
    }
  }
  ok('fixtures: five documents, every scene reads as a scene, every question has a task');

  {
    /* the bridge: two batteries and a middle branch — the middle current passes zero and changes sign with the slider */
    const at = (u2) => { const p = new m.Program(m.drawingOf(F.circuit.scenes.bridge).live, { fixed: { u2 } }); p.settle(); return num(p.world.get('rm').env.through); };
    near(at(9), 0, 1e-9, 'balanced at 9 V');
    const lo = at(6), hi = at(12);
    assert.ok(Math.abs(lo) > 0.1 && Math.abs(hi) > 0.1 && Math.sign(lo) === -Math.sign(hi), `sign flips: ${lo} / ${hi}`);
    ok('circuit/bridge: the middle current is exactly 0 at 9 V and changes sign across it');
    /* the sandbox: closing the circuit lights the lamp */
    const sb = new m.Program(m.drawingOf(F.circuit.scenes.sandbox).live);
    sb.settle();
    assert.ok(sb.env.state === 'open' || sb.env.state === 'floating', `unfinished: ${sb.env.state}`);
    sb.workshop.connect('przewod', 'lamp.b', 'bat.minus');
    sb.settle();
    assert.ok(num(sb.world.get('lamp').env.through) > 0.1, 'the lamp lights');
    ok('circuit/sandbox: open at first, the drawn wire closes it');
  }
  {
    const p = new m.Program(m.drawingOf(F.christmas.scenes.derivation).live);
    p.settle();
    assert.equal(p.world.get('poczecie_z').env.date, '0030-03-25');
    assert.equal(p.world.get('narodzenie_z').env.date, '0030-12-25');
    assert.equal(p.world.get('narodzenie_w').env.date, '0031-01-06', 'across the year boundary');
    assert.equal(p.world.get('objawienie').env.date, '0031-01-06');
    assert.equal(p.runToEnd(), true, 'the goal reads the derived dates');
    ok('christmas: 25 III + 9 months = 25 XII, 6 IV + 9 months = 6 I (next year); the goal is reached');
  }

  /* layout: no problems at any step on a phone (the import check, as the MCP runs it) */
  for (const [name, doc] of Object.entries(F)) {
    for (const [key, scene] of Object.entries(doc.scenes)) {
      const report = JSON.parse(await m.recreatioDrawingCheck(JSON.stringify({ drawing: scene, devices: ['phone'], maxBoxes: 0, lang: 'pl' }), '{}'));
      const open = (doc.openAtStart ?? []).includes(key);
      const bad = (report.problems ?? []).filter((x) => !(open && /^scene\.net\.(open|floating)$/.test(x.code)));
      assert.deepEqual(bad.map((x) => `${x.code} ${x.message ?? ''}`), [], `${name}/${key}: layout problems`);
    }
  }
  ok('fixtures: no layout problems on a phone at any step (text cut, overlap, outside, ports, network, layout)');
  {
    const warnings = [];
    for (const doc of Object.values(F)) {
      if (doc.questions.length === 0) continue;
      const plan = { entities: doc.questions.map((q, i) => ({ id: `q${i}`, kinds: ['question'], data: q })) };
      warnings.push(...m.interactiveImportWarnings(plan));
    }
    assert.deepEqual(warnings, [], 'import warnings');
    ok('fixtures: the import check finds nothing (each task\'s own solution passes its grader)');
  }

  /* -- 2. the tasks, graded by state --------------------------------------------------------------------------------------- */
  {
    /* point */
    const q = F.cell.questions[0];
    const p = fresh(q);
    assert.equal(check(q, given(p)).correct, false, 'nothing tapped');
    p.workshop.select('plazmid');
    assert.equal(check(q, given(p)).correct, false, 'the wrong part');
    p.workshop.select('nukleoid');
    const right = check(q, given(p));
    assert.equal(right.correct, true);
    assert.equal(right.expected, 'Nukleoid');
    ok('point: the tapped part decides (none / wrong / right)');
    /* find the error: the same grader on any form */
    const e = { ...q, sceneTask: { kind: 'error', answer: ['plazmid', 'rybosom'] } };
    p.workshop.select('rybosom');
    assert.equal(check(e, given(p)).correct, true, 'any of the accepted ids');
    p.workshop.select('wicz');
    assert.equal(check(e, given(p)).correct, false);
    ok('find the error: the tapped id of the wrong part (one of several accepted)');
  }
  {
    /* label */
    const q = F.cell.questions[1];
    const p = fresh(q);
    const place = (card, callout) => assert.ok(m.task.placeCard(p, card, callout), `${card} on ${callout}`);
    for (const part of ['sciana', 'blona', 'nukleoid', 'rybosom', 'plazmid']) place(`k_${part}`, `c_${part}`);
    const missing = check(q, given(p));
    assert.equal(missing.correct, false, 'one card missing');
    near(missing.correctness, 5 / 6, 1e-9, 'share right');
    place('k_wicz', 'c_wicz');
    assert.equal(check(q, given(p)).correct, true);
    place('k_nukleoid', 'c_plazmid');
    place('k_plazmid', 'c_nukleoid');
    const swapped = check(q, given(p));
    assert.equal(swapped.correct, false, 'two cards swapped');
    near(swapped.correctness, 4 / 6, 1e-9, 'share right after the swap');
    ok('label: every card on the right callout (partial share, swapped cards rejected)');
  }
  {
    /* order — rock layers (a list) */
    const q = F.rocks.questions[0];
    const want = ['gleba', 'zyla', 'uskok', 'wapien', 'lupek', 'piaskowiec', 'granit'];
    const p = fresh(q);
    assert.equal(check(q, given(p)).correct, false, 'the scrambled start');
    const sorted = new m.Program(live(q), { replay: { things: want.map((id) => ({ id, kind: 'zdarzenie', parent: null, props: {} })) } });
    sorted.settle();
    assert.deepEqual(m.task.sceneState(sorted).order, want);
    const right = check(q, given(sorted));
    assert.equal(right.correct, true);
    assert.equal(right.expected, 'Gleba (warstwa) → Żyła bazaltowa (przecina uskok) → Uskok (przecina trzy warstwy) → Wapień (warstwa) → Łupek (warstwa) → Piaskowiec (warstwa) → Granit podłoża');
    /* two neighbours swapped: partial */
    const swap = [...want];
    [swap[1], swap[2]] = [swap[2], swap[1]];
    const wrong = new m.Program(live(q), { replay: { things: swap.map((id) => ({ id, kind: 'zdarzenie', parent: null, props: {} })) } });
    wrong.settle();
    const bad = check(q, given(wrong));
    assert.equal(bad.correct, false);
    near(bad.correctness, 5 / 7, 1e-9, 'five of seven in place');
    ok('order (layers): the order of ids decides; swapped neighbours are partly right');
  }
  {
    /* order — a ring: any rotation of the cycle is the same cycle; a reversed one is not */
    const q = F.calvin.questions[0];
    const ids = ['rubp', 'pga', 'bpg', 'g3p', 'ru5p'];
    const as = (list) => { const p = new m.Program(live(q), { replay: { things: list.map((id) => ({ id, kind: 'stacja', parent: null, props: {} })) } }); p.settle(); return p; };
    assert.equal(check(q, given(as(ids))).correct, true);
    assert.equal(check(q, given(as(['bpg', 'g3p', 'ru5p', 'rubp', 'pga']))).correct, true, 'a rotation is the same cycle');
    assert.equal(check(q, given(as([...ids].reverse()))).correct, false, 'the other direction is not');
    assert.equal(check(q, given(fresh(q))).correct, false, 'the scrambled start');
    ok('order (ring): the cycle in any rotation is right, the reverse direction and the scrambled start are not');
  }
  {
    /* connect — a computed goal: any correct circuit is accepted */
    const q = F.circuit.questions[0];
    const start = () => new m.Program(live(q));
    const remove = (p, id) => assert.ok(p.workshop.removeThing(p.world.get(id)), `remove ${id}`);
    const wire = (p, a, b) => assert.ok(p.workshop.connect('przewod', a, b), `wire ${a} ${b}`);
    assert.equal(check(q, given(start())).correct, false, 'the ammeter lies outside');

    /* the author's way: between R2 and the battery's minus */
    const a = start(); remove(a, 'w4'); wire(a, 'r2.b', 'a1.a'); wire(a, 'a1.b', 'bat.minus');
    assert.equal(check(q, given(a)).correct, true, 'the author\'s circuit');
    /* the other correct way: between R1.b and R2.a (still in series with R2, either side) */
    const b = start(); remove(b, 'w2'); wire(b, 'r1.b', 'a1.a'); wire(b, 'a1.b', 'r2.a');
    assert.equal(check(q, given(b)).correct, true, 'an alternative correct circuit');
    /* and with the ammeter turned the other way round */
    const c = start(); remove(c, 'w4'); wire(c, 'r2.b', 'a1.b'); wire(c, 'a1.a', 'bat.minus');
    assert.equal(check(q, given(c)).correct, true, 'the ammeter the other way round');
    /* wrong: in series with R1 (the whole current), across R2 (a short), in series with R3, nothing wired */
    const w1 = start(); remove(w1, 'w1'); wire(w1, 'bat.plus', 'a1.a'); wire(w1, 'a1.b', 'r1.a');
    assert.equal(check(q, given(w1)).correct, false, 'in series with R1 measures the whole current');
    const w2 = start(); wire(w2, 'a1.a', 'r2.a'); wire(w2, 'a1.b', 'r2.b');
    assert.equal(check(q, given(w2)).correct, false, 'across R2 it is a short');
    const w3 = start(); remove(w3, 'w5'); wire(w3, 'r3.b', 'a1.a'); wire(w3, 'a1.b', 'bat.minus');
    assert.equal(check(q, given(w3)).correct, false, 'in series with R3');
    ok('connect (goal): the ammeter in series with R2 — the author\'s way, another place and the other way round are accepted; R1, R3 and parallel are rejected');
  }
  {
    /* connect — a set of edges with signs (an influence diagram) */
    const diagram = {
      size: [330, 260], elements: [{ type: 'world' }],
      world: {
        kinds: [{ name: 'wielkosc', label: 'Wielkość', can: { connect: true } }, { name: 'plus', label: 'wzmacnia', link: { sort: 'plus' }, can: { connect: true, remove: true } },
          { name: 'minus', label: 'osłabia', link: { sort: 'minus' }, can: { connect: true, remove: true } }],
        things: [{ id: 'a', kind: 'wielkosc', text: 'Temperatura' }, { id: 'b', kind: 'wielkosc', text: 'Parowanie' }, { id: 'c', kind: 'wielkosc', text: 'Wilgoć gleby' }],
        space: { kind: 'flow' }
      }
    };
    const q = { form: 'interactive', prompt: 'Połącz wielkości strzałkami + i −', drawing: diagram, sceneTask: { kind: 'connect', edges: [{ a: 'a', b: 'b', sort: 'plus', kind: 'plus' }, { a: 'b', b: 'c', sort: 'minus', kind: 'minus' }] } };
    const p = new m.Program(live(q));
    assert.equal(check(q, given(p)).correct, false);
    p.workshop.connect('plus', 'a', 'b');
    const half = check(q, given(p));
    assert.equal(half.correct, false);
    near(half.correctness, 1 / 2, 1e-9, 'one of two');
    p.workshop.connect('plus', 'b', 'c');
    assert.equal(check(q, given(p)).correct, false, 'the wrong sign');
    p.workshop.undo();
    p.workshop.connect('minus', 'b', 'c');
    assert.equal(check(q, given(p)).correct, true, 'both edges with their signs');
    p.workshop.connect('plus', 'c', 'a');
    assert.equal(check(q, given(p)).correct, false, 'an extra connection is wrong');
    const solved = m.solutionGiven(m.readSceneTask(q.sceneTask), live(q), {});
    assert.ok(solved.world.things.filter((t) => t.ends).length === 2);
    ok('connect (edges): the set of connections with their signs; a wrong sign or an extra one is rejected');
  }
  {
    /* answers carry the task; the fingerprint changes with it; sessions do not see it */
    const q = F.cell.questions[0];
    const s = spec(q);
    assert.deepEqual(m.interactiveExpected(s).k, s.sceneTask);
    const plain = spec({ ...q, sceneTask: undefined });
    assert.equal('k' in m.interactiveExpected(plain), false, 'old questions keep their fingerprint');
    assert.equal(m.stripInteractive(s).sceneTask, undefined, 'the participants of a session do not get the answer');
    const p = fresh(q);
    p.workshop.select('plazmid');
    assert.equal(m.givenValuesText(s, given(p)), 'Plazmid');
    ok('the task is part of the fingerprint, hidden from session participants, and the answer is told in words');
  }

  /* -- 3. the author's solution passes its own grader ---------------------------------------------------------------------- */
  for (const [name, doc] of Object.entries(F)) {
    for (const q of doc.questions) {
      const r = m.drawingReport(q);
      assert.deepEqual(r.problems, [], `${name}: no problems`);
      assert.equal(r.solved, true, `${name}: the solution passes (${q.prompt.slice(0, 30)})`);
    }
  }
  ok('every fixture task: drawingReport says the author\'s solution is solved, with no problems');
  {
    const unread = m.drawingReport({ ...F.cell.questions[0], sceneTask: { kind: 'point' } });
    assert.ok(unread.problems.length > 0, 'a task that is not understood is reported');
    ok('a task without answer is reported');
  }

  /* -- 4. the explanation ---------------------------------------------------------------------------------------------------- */
  {
    const q = F.circuit.questions[0];
    const s = spec(q);
    const d = m.drawingOf(q.drawing);
    const start = () => new m.Program(live(q));
    /* a wrong circuit: the ammeter across R2 */
    const wrong = start(); wrong.workshop.connect('przewod', 'a1.a', 'r2.a'); wrong.workshop.connect('przewod', 'a1.b', 'r2.b');
    const ex = m.explainScene(s, given(wrong), d);
    assert.equal(ex.correct, false);
    assert.equal(ex.sideBySide, true);
    assert.ok(ex.right !== null && ex.right.world !== null);
    const diff = [...ex.differences].sort();
    assert.ok(diff.length >= 3, `differences: ${diff}`);
    assert.ok(diff.includes('w4'), 'the wire the solution removed');
    const wrongIds = wrong.worldSnapshot().things.filter((t) => t.ends && !['w1', 'w2', 'w3', 'w4', 'w5'].includes(t.id)).map((t) => t.id);
    assert.ok(wrongIds.every((id) => diff.includes(id)), 'the learner\'s own wires are marked');
    assert.deepEqual([...ex.mine.marks].sort(), diff);
    assert.deepEqual([...ex.right.marks].sort(), diff);
    /* a correct, alternative circuit: side by side too (it differs from the author's) */
    const alt = start(); alt.workshop.removeThing(alt.world.get('w2')); alt.workshop.connect('przewod', 'r1.b', 'a1.a'); alt.workshop.connect('przewod', 'a1.b', 'r2.a');
    const exAlt = m.explainScene(s, given(alt), d);
    assert.equal(exAlt.correct, true);
    assert.equal(exAlt.sideBySide, true, 'a correct circuit that differs from the author\'s is shown beside it');
    /* exactly the author's circuit: one picture */
    const same = start(); same.workshop.removeThing(same.world.get('w4')); same.workshop.connect('przewod', 'r2.b', 'a1.a'); same.workshop.connect('przewod', 'a1.b', 'bat.minus');
    const exSame = m.explainScene(s, given(same), d);
    assert.equal(exSame.correct, true);
    assert.equal(exSame.sideBySide, false);
    assert.deepEqual(exSame.differences, []);
    ok('explanation (connect): the learner\'s wires and the author\'s differences are marked on both sides; an alternative correct circuit is shown beside the author\'s; the same circuit shows once');
  }
  {
    const q = F.cell.questions[0];
    const s = spec(q);
    const d = m.drawingOf(q.drawing);
    const p = fresh(q); p.workshop.select('plazmid');
    const ex = m.explainScene(s, given(p), d);
    assert.equal(ex.sideBySide, true);
    assert.deepEqual(ex.mine.marks, ['plazmid']);
    assert.deepEqual(ex.right.marks, ['nukleoid']);
    p.workshop.select('nukleoid');
    assert.equal(m.explainScene(s, given(p), d).sideBySide, false);
    const lq = F.cell.questions[1];
    const lp = fresh(lq);
    m.task.placeCard(lp, 'k_nukleoid', 'c_plazmid');
    const lex = m.explainScene(spec(lq), given(lp), m.drawingOf(lq.drawing));
    assert.ok(lex.mine.marks.includes('plazmid') && lex.mine.marks.includes('sciana'), 'labels: the parts whose card is wrong');
    assert.equal(lex.right.scene.cards.c_wicz, 'k_wicz', 'the solution shows every card on its callout');
    const oq = F.rocks.questions[0];
    const op = fresh(oq);
    const oex = m.explainScene(spec(oq), given(op), m.drawingOf(oq.drawing));
    assert.equal(oex.sideBySide, true);
    assert.ok(oex.differences.length > 0 && oex.differences.every((id) => ['gleba', 'zyla', 'uskok', 'wapien', 'lupek', 'piaskowiec', 'granit'].includes(id)));
    assert.deepEqual(oex.right.world.things.map((t) => t.id), ['gleba', 'zyla', 'uskok', 'wapien', 'lupek', 'piaskowiec', 'granit'], 'the solution is the right order');
    ok('explanation (point, label, order): tapped vs right part, wrong cards, elements out of place; solved answers show once');
  }

  /* -- 5. a question points to a named scene ("drawing": "@name") ------------------------------------------------------------- */
  {
    const base = F.cell.questions[0];
    const graphicDoc = { id: 'g1', kind: 'graphic', data: { name: 'komorka', _ref: 'komorka', drawing: base.drawing } };
    const lookup = m.planGraphicLookup([graphicDoc]);
    const named = { ...base, drawing: '@komorka' };
    assert.equal(m.questionGraphicRef(named.drawing), '@komorka');
    assert.equal(m.questionGraphicRef(base.drawing), null, 'a self-contained drawing is never a name');
    assert.equal(m.questionGraphicRef(JSON.stringify(base.drawing)), null, 'nor its JSON text');
    assert.equal(m.resolveQuestionGraphic(base, lookup), base, 'self-contained: untouched');
    assert.deepEqual(m.resolveQuestionGraphic(named, lookup).drawing, base.drawing, 'the name becomes the drawing');
    /* with changes for this question only (same words as a slide) */
    const over = m.resolveQuestionGraphic({ ...base, drawing: { graphic: '@komorka', hide: ['wicz'] } }, lookup);
    assert.ok(Array.isArray(over.drawing.elements));
    /* the card is built with the scene and graded like the self-contained one */
    const entity = { id: 'qn', kinds: ['question'], data: named };
    assert.equal(m.questionCard(entity, 's', { look: undefined, pool: () => [] }), null, 'unknown without a library: no card');
    const card = m.questionCard(entity, 's', { look: undefined, pool: () => [], graphic: lookup });
    assert.ok(card !== null && card.answer.form === 'interactive' && card.answer.sceneTask?.kind === 'point', 'a card from the named scene');
    const p = new m.Program(m.drawingOf(card.answer.drawing ? JSON.parse(card.answer.drawing) : null).live);
    p.settle(); p.workshop.select('nukleoid');
    assert.equal(m.checkInteractive(card.answer, given(p)).correct, true, 'graded through the named scene');
    /* the import check: the document's own graphics, else the library's, else a warning */
    const plan = (docs, graphic) => ({ entities: [{ id: 'qn', kinds: ['question'], data: named }], docs, ...(graphic === undefined ? {} : { graphic }) });
    assert.deepEqual(m.interactiveImportWarnings(plan([graphicDoc])), [], 'resolved in the document');
    assert.deepEqual(m.interactiveImportWarnings(plan([], (ref) => (ref === '@komorka' ? { id: 'lib', drawing: base.drawing } : null))), [], 'resolved in the library');
    const unknown = m.interactiveImportWarnings(plan([]));
    assert.equal(unknown.length, 1);
    assert.ok(/komorka/.test(unknown[0]), `names the graphic: ${unknown[0]}`);
    ok('named scene in a question: resolved at card build, graded, checked in the import (document, library, unknown warned); self-contained drawings untouched');
  }

  console.log(`\napp-scene-tasks-check: ${passed} checks passed`);
} catch (error) {
  console.error(error);
  console.error(`\napp-scene-tasks-check: FAILED after ${passed} passed`);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
}
