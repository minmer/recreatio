/**
 * 2026-12-21 — THE TEXT LAB, without a browser and without a database:
 *   1. Word indices (library/words.ts): the tokenizer on the shared vectors (the C# test `WordsChecks` uses the same ones),
 *      numbers kept across a correction of another block, markup not counted;
 *   2. the text kit: read, checked (`textKitProblems`) — a right kit is clean, each kind of mistake is named;
 *   3. the five phases of the fixture (scripts/fixtures/text-lab.json — TEST WORDING, not an edition): the kit reached by
 *      "@ref", the untouched scene does not reach a goal, the author's `solved` does (checkInteractive = the real grader),
 *      every goal line (`clauseOf`) compiles on the Program, the findings `take` (`takenValue`), the teacher's `steps`;
 *   4. the engine by hand: colour/mark/split/join/link/stack/unstack/moveLevel/note/layer, undo/redo/reset, offer gating,
 *      every rule layer (sameForm, sharedWordsAcrossLink, unlinkedWordsInTarget), a link without shared words flagged, not
 *      refused; every function of the language (segments, links, words, stones) and the structure values;
 *   5. the answer: `worldSnapshot().text` played back (`replay`) gives the same values;
 *   6. the same lab with its texts IN THE LIBRARY (a source text imported by the app's own import): the verses are found by work and
 *      place, words counted alike, the tower's goal reached; before they are here the check says nothing about the solution.
 *
 *   node scripts/app-text-lab-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-text-lab-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}library/words';
export { drawingOf } from '${app}pages/motion/drawing';
export { Program } from '${app}pages/motion/liveRun';
export { kitLookup, withKits } from '${app}pages/motion/scene/kitRefs';
export { kitProblems } from '${app}pages/motion/scene/kitCheck';
export { clauseOf, readGoal } from '${app}pages/motion/scene/goal';
export { textKitProblems } from '${app}pages/motion/text/textCheck';
export { rangeEnds, readTextKit, readTextWorld } from '${app}pages/motion/text/textModel';
export { TextRun } from '${app}pages/motion/text/textRun';
export { checkInteractive, interactiveSpec, takenValue, takeReadable } from '${app}cogita/interactive';
export { solutionGiven, readSceneTask } from '${app}cogita/sceneTask';
export { readTextsOf, versesOf } from '${app}cogita/TextSources';
export { useLabTexts } from '${app}cogita/labTexts';
export { interactiveImportWarnings } from '${app}cogita/interactiveCheck';
export { drawingReport } from '${app}cogita/interactiveCheck';
export { keepVerses, missingTexts, textNames, textsHeld, textsIn } from '${app}pages/motion/text/textSources';
export * as S from '${app}library/sourceText';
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
const seeded = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const num = (v) => (typeof v === 'number' ? v : Number(v));
const run = (p, src) => { const e = p.compile(src, 'check', [], true); assert.ok(e !== null, `${src}: ${JSON.stringify(p.problems.slice(-1))}`); return e.run(p.env); };

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

  /* -- 1. word indices --------------------------------------------------------------------------------------------------- */
  const VECTORS = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/words-vectors.json'), 'utf8'));
  for (const v of VECTORS) assert.deepEqual(m.wordsOf(v.text), v.words, `tokenizer: ${JSON.stringify(v.text)}`);
  ok(`tokenizer: ${VECTORS.length} shared vectors (apostrophes, hyphens, digits, [labels], $TeX$, {{fields}}, NFC)`);
  {
    const before = ['Duch Pana nade mną.', 'Rok łaski Pana.', 'Koniec.'];
    const stored = m.partWords(before);
    assert.equal(stored.v, m.WORDS_VERSION);
    const after = ['Duch Pana nade mną.', 'Rok łaski Pańskiej, teraz.', 'Koniec.'];
    const again = m.partWords(after, { texts: before, words: stored });
    assert.deepEqual(again.b[0], stored.b[0], 'an untouched block keeps its numbers');
    assert.deepEqual(again.b[2], stored.b[2]);
    assert.deepEqual(m.blockWords(after[1], again, 1), ['Rok', 'łaski', 'Pańskiej', 'teraz']);
    /* a stored list that no longer fits its text is not trusted: the words are counted again */
    assert.deepEqual(m.blockWords('Inny tekst', stored, 0), ['Inny', 'tekst']);
    assert.equal(m.readStoredWords({ v: 99, b: [] }), null, 'another version of the tokenizer is not read');
    assert.equal(m.wordForm('Pana’s'), "pana's");
    ok('stored words: kept across a correction of another block, recounted where the text changed, versioned');
  }

  /* -- 2. the kit -------------------------------------------------------------------------------------------------------- */
  const F = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/text-lab.json'), 'utf8'));
  const kit = F.kits[0];
  assert.deepEqual(m.textKitProblems(kit), [], 'the fixture kit is clean');
  assert.deepEqual(m.kitProblems(kit), [], 'kitProblems sends a text kit to its own check');
  const bad = {
    kind: 'text', unit: 'line',
    categories: [{ id: 'a' }, { id: 'a' }],
    linkKinds: [{ id: 'cite' }],
    ruleLayers: [{ id: 'x', rule: 'nope' }, { id: 'y', rule: 'unlinkedWordsInTarget', of: 'quote' }, { id: 'z', rule: 'sameForm', show: 'blink' }],
    structures: [{ id: 's', type: 'pyramid', pairLink: 'mirror' }],
    readouts: [{ id: 'r1', of: 'nope', value: 'wordsCovered / ' }, { id: 'r2', of: 's', value: 'covered / 2' }]
  };
  const found = m.textKitProblems(bad).join('\n');
  for (const word of ['"unit"', '"a"', '"nope"', '"quote"', '"blink"', '"pyramid"', '"mirror"', 'r1', '"covered"']) assert.ok(found.includes(word), `kit problem names ${word}:\n${found}`);
  assert.ok(m.textKitProblems({ kind: 'text' }).length === 1, 'an empty text kit');
  ok('text kit: the fixture kit clean; unknown unit/rule/show/type/link kind/structure, twice, bad readout, empty — each named');
  {
    /* the dictionary of forms */
    const dict = { kind: 'text', categories: [{ id: 'a' }], linkKinds: [{ id: 'cite', noShared: 'why?' }], structures: [],
      ruleLayers: [{ id: 'again', rule: 'sameForm' }, { id: 'exact', rule: 'sameForm', by: 'form' }, { id: 'both', rule: 'sharedWordsAcrossLink', of: 'cite' }, { id: 'bothExact', rule: 'sharedWordsAcrossLink', of: 'cite', by: 'form' }, { id: 'left', rule: 'unlinkedWordsInTarget', of: 'cite' }],
      forms: { bell: ['bells', 'Bell’s'], ring: ['rang', 'rings'] } };
    assert.deepEqual(m.textKitProblems(dict), []);
    const world = { textKit: dict, texts: [{ id: 'one', loc: '1', verses: [{ loc: '1', text: 'The bell rang, the bells rang.' }] }, { id: 'two', loc: 'c', verses: [{ loc: 'c', text: 'Dzwon rings.' }] }], segments: [{ id: 'x', text: 'one', loc: '1', words: [1, 3] }, { id: 'y', text: 'two', loc: 'c' }] };
    const run = (w) => { const r = new m.TextRun(m.readTextWorld(w)); r.link('x', 'y', 'cite'); return r; };
    const said = (r, layer) => r.layerWords(layer).map((h) => `${h.t}${h.w}`).join(' ');
    const r = run(world);
    assert.equal(said(r, 'again'), 'one0 one1 one2 one3 one4 one5', 'the, bell/bells, rang — all of them come again');
    assert.equal(said(r, 'exact'), 'one0 one2 one3 one5', 'as written: bell and bells are two words');
    assert.equal(said(r, 'both'), 'one2 two1', 'rang and rings are one word across the link');
    assert.equal(said(r, 'bothExact'), '');
    assert.equal(said(r, 'left'), 'two0');
    const l = r.state().links[0];
    assert.deepEqual([r.sharedOf(l.id), r.flagged(l.id)], [1, false]);
    /* the scene's own dictionary goes on top: another language under the same headword */
    const more = run({ ...world, forms: { bell: ['dzwon'] } });
    assert.equal(said(more, 'both'), 'one1 one2 two0 two1');
    assert.equal(more.flagged(more.state().links[0].id), false);
    assert.equal(run({ ...world, textKit: { ...dict, forms: undefined } }).flagged(l.id) || run({ ...world, textKit: { ...dict, forms: undefined } }).sharedOf(l.id) === 0, true, 'without a dictionary the link shares nothing');
    const env = {}; r.publish(env);
    assert.deepEqual(env.both.map((x) => [x.fields.form, x.fields.lemma]), [['rang', 'ring'], ['rings', 'ring']]);
    assert.deepEqual(m.readTextWorld({ ...world, forms: { gate: ['gates'], bell: [] } }).problems, ['forms.gate'], 'a line that meets no word of the texts');
    const wrong = m.textKitProblems({ ...dict, forms: { bell: ['bells'], gate: ['bells', 'the gate'], door: 'doors' }, ruleLayers: [{ id: 'q', rule: 'sameForm', by: 'lemma' }] }).join('\n');
    for (const word of ['„bells”', '„the gate”', '„door”', 'lemma']) assert.ok(wrong.includes(word) || wrong.includes(word.replace(/[„”]/g, '"')), `${word}:\n${wrong}`);
    assert.equal(m.textKitProblems({ ...dict, forms: ['bell'] }).length, 1);
    ok('forms: a dictionary makes „bell” and „bells” one word — repeated, shared across a link, left out, also between languages; "by": "form" compares as written; slips are named');
  }
  assert.deepEqual(m.rangeEnds('Łk 4,16-20'), ['Łk 4,16', 'Łk 4,20']);
  assert.deepEqual(m.rangeEnds('Łk 4,16–5,2'), ['Łk 4,16', 'Łk 5,2']);
  assert.deepEqual(m.rangeEnds('Iz 58,6'), ['Iz 58,6', 'Iz 58,6']);
  ok('places: ranges written short or long');

  /* -- 3. the five phases -------------------------------------------------------------------------------------------------- */
  const lookup = m.kitLookup(F.kits.map((data) => ({ data })));
  const withKit = (q) => ({ ...q, drawing: m.withKits(q.drawing, lookup) });
  const Q = F.questions.map(withKit);
  assert.ok(Q.every((q) => typeof q.drawing.world.kits[0] === 'object'), 'the kit reached by "@test/tekst"');
  const live = (q) => m.drawingOf(q.drawing).live;
  const fresh = (q) => { const p = new m.Program(live(q)); p.settle(); return p; };
  const spec = (q) => m.interactiveSpec(q, seeded(7));
  const given = (p) => ({ vars: p.snapshot(), world: JSON.parse(JSON.stringify(p.worldSnapshot())), scene: { tapped: null, cards: {} } });
  for (const [i, q] of Q.entries()) {
    const p = fresh(q);
    assert.ok(p.text !== null, `phase ${i + 1}: the scene has texts`);
    assert.deepEqual(p.problems.map((x) => `${x.where}: ${x.error}`), [], `phase ${i + 1}: no problems`);
    /* every goal line compiles on the Program and is false at the start */
    const parts = m.readGoal(q.sceneTask.goal).parts;
    assert.ok(parts.length >= 1);
    for (const part of parts) {
      m.clauseOf(part.when);
      const e = p.compile(part.when, 'goal', [], true);
      assert.ok(e !== null, `phase ${i + 1}: goal line ${part.when}: ${JSON.stringify(p.problems)}`);
    }
    const untouched = m.checkInteractive(spec(q), given(p));
    assert.equal(untouched.correct, false, `phase ${i + 1}: the untouched scene does not reach the goal`);
    const sol = m.solutionGiven(m.readSceneTask(q.sceneTask), live(q), {});
    assert.ok(sol !== null && sol.world?.text !== undefined, `phase ${i + 1}: solved builds a text state`);
    const right = m.checkInteractive(spec(q), { vars: {}, world: sol.world, scene: sol.scene });
    assert.equal(right.correct, true, `phase ${i + 1}: solved reaches the goal`);
  }
  ok('five phases: kit by @ref, no problems, goal lines compile, untouched ✗, solved ✓ (the real grader)');
  {
    /* phase 1 offers two categories: the third cannot be used */
    const p = fresh(Q[0]);
    assert.equal(p.text.mark('lk', 0, 0, 'hear'), null, 'phase 1: "hear" is not open');
    assert.ok(p.text.mark('lk', 0, 0, 'act') !== null);
    assert.equal(p.text.link(p.text.state().segs[0].id, p.text.state().segs[0].id, 'citation'), null);
    ok('phase 1: only the two offered categories, no links');
  }
  for (const f of F.findings) {
    const q = Q[f.question - 1];
    const v = m.takenValue(spec(q), null, f.take);
    assert.ok(m.takeReadable(spec(q), f.take), `${f.take} readable`);
    if (f.take === 'count(omitted)') assert.equal(v, F.expect.omitted, `finding ${f.take}`);
    if (f.take === 'tower.levels') assert.equal(v, F.expect.levels, `finding ${f.take}`);
  }
  ok(`findings: count(omitted) = ${F.expect.omitted}, tower.levels = ${F.expect.levels} (takenValue of the author's solution)`);
  {
    /* the learner's own answer gives its own value */
    const p = fresh(Q[2]);
    p.text.apply(F.questions[2].sceneTask.solved.text);
    const own = m.takenValue(spec(Q[2]), given(p), 'count(omitted)');
    assert.equal(own, F.expect.omitted);
    ok('take on the learner\'s own answer (replayed text state)');
  }
  {
    /* teacher steps: layers on, a stone on top; going back undoes */
    const p = fresh(Q[4]);
    assert.ok(p.sceneStep(1));
    assert.deepEqual(p.text.state().layers, ['omitted']);
    assert.ok(p.sceneStep(2));
    assert.equal(num(run(p, 'tower.levels')), 1);
    assert.ok(p.sceneStep(0));
    assert.deepEqual(p.text.state().layers, []);
    assert.equal(num(run(p, 'tower.levels')), 0);
    ok('steps: do.text switches layers and builds; going back starts from the beginning');
  }

  /* -- 4. the engine by hand ---------------------------------------------------------------------------------------------- */
  const p = fresh(Q[4]);
  const T = p.text;
  const lk = T.text('lk');
  const at = (loc, n) => lk.verses.find((v) => v.loc === loc).start + n - 1;
  const value = (src) => { const e = p.compile(src, 'check', [], true); assert.ok(e !== null, `${src}: ${JSON.stringify(p.problems.slice(-1))}`); return e.run(p.env); };
  /* mark, colour, split, join */
  const a = T.mark('lk', at('Łk 4,16', 1), at('Łk 4,16', 3), 'act');
  assert.ok(a !== null);
  assert.equal(num(value("count(segments(lk, 'Łk 4,16'))")), 1);
  assert.ok(T.split(a, at('Łk 4,16', 2)));
  assert.equal(T.state().segs.length, 2);
  const [s1, s2] = T.state().segs.map((g) => g.id);
  assert.ok(T.join(s1, s2));
  assert.equal(T.state().segs.length, 1);
  assert.ok(T.colour(a, 'quote'));
  assert.equal(value("segments(lk, 'Łk 4,16')[0].cat"), 'quote');
  assert.ok(T.undo()); assert.equal(T.seg(a).cat, 'act');
  assert.ok(T.redo()); assert.equal(T.seg(a).cat, 'quote');
  assert.ok(T.colour(a, null));
  assert.equal(T.seg(a), undefined, 'a learner segment with nothing on it goes');
  T.reset();
  assert.equal(T.state().segs.length, 0);
  ok('mark, split, join, colour, undo/redo, tidy, reset');
  /* overlap cuts back */
  const wide = T.mark('lk', at('Łk 4,16', 1), at('Łk 4,16', 6), 'act');
  const mid = T.mark('lk', at('Łk 4,16', 3), at('Łk 4,16', 4), 'quote');
  assert.deepEqual(T.state().segs.map((g) => [g.a - at('Łk 4,16', 1) + 1, g.b - at('Łk 4,16', 1) + 1, g.cat]), [[1, 2, 'act'], [3, 4, 'quote'], [5, 6, 'act']]);
  assert.ok(wide !== null && mid !== null);
  T.reset();
  ok('a new segment over others cuts them back (split: true)');
  /* links, shared, flagged, noted */
  const q = T.mark('lk', at('Łk 4,18', 1), at('Łk 4,19', 5), 'quote');
  const iz = T.text('iz');
  const i61 = T.mark('iz', 0, iz.words - 1, 'quote');
  const l1 = T.link(q, i61, 'citation');
  assert.ok(l1 !== null);
  assert.equal(T.link(i61, q, 'citation'), l1, 'the same pair and kind only once');
  /* words taken without a colour: they stand until they are linked, keep the colour they are cut out of, and go when let go */
  const loose = T.mark('lk', at('Łk 4,22', 1), at('Łk 4,22', 2), null);
  assert.ok(T.seg(loose) !== undefined && T.seg(loose).cat === null);
  T.sweep();
  assert.equal(T.seg(loose), undefined);
  const inside = T.mark('lk', at('Łk 4,18', 2), at('Łk 4,18', 3), null);
  assert.equal(T.seg(inside).cat, 'quote');
  while (T.segAt('lk', at('Łk 4,18', 2)).id !== q) assert.ok(T.undo());
  const w25 = T.mark('lk', at('Łk 4,25', 1), at('Łk 4,25', 8), 'act');
  const i58 = T.mark('iz58', 0, 3, 'quote');
  const l2 = T.link(w25, i58, 'citation');
  assert.ok(l2 !== null, 'a link without shared words is not refused');
  assert.equal(num(value("count(links('citation'), it.flagged == 1)")), 1);
  assert.equal(num(value("all(links('citation'), it.shared > 0 || it.noted)")), 0);
  assert.ok(T.note(w25, 'aluzja: post i wyzwolenie'));
  assert.equal(num(value("all(links('citation'), it.shared > 0 || it.noted)")), 1, 'an explained allusion passes');
  assert.equal(num(value("links('citation')[0].n")), 1);
  assert.equal(num(value("links('citation')[1].n")), 2);
  ok('links: numbered, once per pair, no shared words → flagged „aluzja? uzasadnij”, a note explains it');
  /* the rule layers */
  T.unlink(l2);
  const forms = (id) => value(`map(${id}, it.form)`);
  const omitted = forms('omitted');
  for (const f of ['pan', 'rany', 'serc', 'złamanych', 'dzień', 'pomsty']) assert.ok(omitted.includes(f), `omitted has ${f}: ${omitted}`);
  assert.ok(!omitted.includes('duch') && !omitted.includes('abym'), 'words Luke has are not omitted');
  const shared = forms('shared');
  for (const f of ['duch', 'abym', 'łaski']) assert.ok(shared.includes(f));
  assert.ok(!shared.includes('rany'));
  const repeat = value("filter(repeat, it.text == 'lk')").map((r) => r.fields.form);
  assert.ok(repeat.includes('abym') && repeat.includes('księgę') && !repeat.includes('nazaretu'), 'sameForm min 2');
  assert.equal(num(value("count(repeat, it.form == 'abym' && it.text == 'lk')")), 4);
  assert.ok(T.layer('omitted', true)); assert.deepEqual(T.state().layers, ['omitted']);
  assert.ok(T.layer('omitted', false));
  const before = num(value('count(omitted)'));
  const i58b = T.mark('iz58', at58('uwolnić'), at58('uciśnionych'), 'quote');
  function at58(word) { const t = T.text('iz58'); return t.verses[0].spans.findIndex(([x, y]) => t.verses[0].text.slice(x, y) === word); }
  T.link(q, i58b, 'citation');
  assert.equal(num(value('count(omitted)')), before + 1, 'Iz 58,6: "uwolnić" left out, "uciśnionych" taken up');
  ok('rule layers: sameForm (repeat), sharedWordsAcrossLink (shared), unlinkedWordsInTarget (omitted) — and switched on/off');
  /* words() */
  assert.equal(num(value("count(words(iz, 'Iz 61,2'))")), 10);
  assert.equal(value("words(iz, 'Iz 61,2')[7].word"), 'pomsty');
  assert.equal(num(value("words(iz, 'Iz 61,2')[7].n")), 8);
  ok('words(text, range): word records with place and number');
  /* the tower */
  T.reset();
  T.apply(F.questions[4].sceneTask.solved.text);
  assert.equal(num(value('tower.levels')), 4);
  assert.equal(num(value('tower.coverage')), 1);
  assert.equal(num(value('tower.mirrored')), 1);
  assert.equal(num(value("contains(tower.top, 'citation')")), 1);
  assert.equal(num(value("count(stones('tower'))")), 7);
  assert.equal(num(value('tower.pairs')), 3);
  assert.ok(T.undo(), 'apply is one step');
  assert.equal(num(value('tower.levels')), 0);
  assert.ok(T.redo());
  assert.ok(T.moveLevel('tower', 1, 2));
  assert.equal(num(value('tower.mirrored')), 0, 'pairs out of order do not mirror');
  assert.ok(T.moveLevel('tower', 2, 1));
  assert.equal(num(value('tower.mirrored')), 1);
  const t20c = T.state().builds.tower[3][1];
  assert.ok(T.unstack('tower', t20c));
  assert.ok(num(value('tower.coverage')) < 1);
  assert.equal(num(value('tower.mirrored')), 0);
  assert.ok(T.stack('tower', t20c));
  assert.equal(num(value('tower.mirrored')), 1, 'stack without a level: beside the lone stone at the bottom');
  ok('tower: levels, coverage (readout), mirrored (pairs around the top + mirror links), top tags, stones(), move/unstack/stack');

  /* -- 5. the answer played back ----------------------------------------------------------------------------------------- */
  const shot = JSON.parse(JSON.stringify(p.worldSnapshot()));
  const back = new m.Program(live(Q[4]), { replay: m.drawingOf(Q[4].drawing) && { things: [], text: shot.text } });
  back.settle();
  assert.deepEqual(back.text.state(), T.state());
  assert.equal(num(run(back, 'tower.coverage')), 1);
  assert.equal(back.text.canUndo(), false, 'a played-back answer has no history');
  ok('answer: worldSnapshot().text replayed gives the same state and values');

  /* -- 6. the texts in the Library --------------------------------------------------------------------------------------- */
  {
    const q = JSON.parse(JSON.stringify(Q[4]));
    const written = q.drawing.world.texts;
    const BT = { id: 'w-bt', kind: 'work', key: 'test-bt', data: { workType: 'bible', title: 'Test', scheme: 'bible' } };
    const portion = (key, label, order, texts) => m.S.planSourceImport({ ...m.S.SOURCE_EXAMPLES.bible, work: '@test-bt', portion: { key, label, order }, blocks: texts.flatMap((t) => t.verses.map((v) => ({ type: 'paragraph', loc: v.loc, text: v.text }))) }, { work: BT });
    const lk = portion('Lk', 'Łukasz', 42, [written[0]]);
    const iz = portion('Iz', 'Izajasz', 23, [written[2], written[1]]);
    assert.ok(!('error' in lk) && !('error' in iz), JSON.stringify([lk.error, iz.error]));
    const m1 = m.S.readManifest(m.S.nextManifest(undefined, BT.id, lk, 'p-lk'));
    const text = { id: 'tx', kind: 'sourcetext', libraryId: 'priv', data: m.S.nextManifest(m1, BT.id, iz, 'p-iz') };
    const parts = { 'p-lk': m.S.partData('tx', BT.id, lk), 'p-iz': m.S.partData('tx', BT.id, iz) };
    const base = [BT];
    const look = { revision: 1, get: (id) => base.find((e) => e.id === id), byKey: (k) => base.find((e) => e.key === k), readable: () => base, texts: (w) => (w === BT.id ? [text] : []), heavy: async (id) => (parts[id] === undefined ? null : { id, kind: 'sourcepart', data: parts[id] }) };
    q.drawing.world.texts = written.map(({ verses, ...t }) => ({ ...t, work: '@test-bt' }));
    const wanted = m.missingTexts(q.drawing);
    assert.equal(wanted.length, 3);
    assert.equal(m.drawingReport(q).solved, null, 'the texts are not here: nothing is said about the solution');
    for (const [i, w] of wanted.entries()) {
      const verses = await m.versesOf(look, w);
      assert.deepEqual(verses.map((v) => [v.loc, v.text]), written[i].verses.map((v) => [v.loc, v.text]), w.loc);
      m.keepVerses(w.work, w.loc, verses);
    }
    assert.deepEqual(await m.versesOf(look, { work: '@test-bt', loc: 'Mk 1,1' }), [], 'a place that is not there: no verses');
    assert.equal(m.missingTexts(q.drawing).length, 0);
    const own = new m.Program(live(Q[4]), {}); const lib = new m.Program(live(q), {});
    assert.deepEqual(lib.text.world.texts.map((t) => t.words), own.text.world.texts.map((t) => t.words), 'the words are counted alike');
    assert.equal(m.drawingReport(q).solved, true, JSON.stringify(m.drawingReport(q).problems));
    ok('texts in the Library: imported as a source text, found by work and place, the tower reached as with written verses');
  }

  /* -- 7. an import check with the texts of the Library ------------------------------------------------------------------ */
  {
    const q = JSON.parse(JSON.stringify(Q[4]));
    const written = q.drawing.world.texts;
    q.drawing.world.texts = written.map(({ verses, ...t }) => ({ ...t, work: '@away' }));
    const asText = { ...q, drawing: JSON.stringify(q.drawing) };
    assert.deepEqual(m.textsIn({ entries: [{ questions: [q, asText, Q[0]] }] }).map((w) => w.loc), written.map((t) => t.loc), 'found anywhere in a document, also in a drawing kept as text; written verses are not wanted');
    const warnings = () => m.interactiveImportWarnings({ entities: [{ id: 'q', kinds: ['question'], data: q }], docs: [] });
    const before = warnings();
    assert.ok(before.some((w) => w.includes('Łk 4,16-30') && w.includes('Rozwiązania nie sprawdzono')), before.join(' | '));
    const held = m.textsHeld();
    /* as the service hands them: blocks, places without the book, a page mark between; one place it could not read */
    const blocks = (t) => t.verses.flatMap((v, i) => [{ type: 'paragraph', loc: i === 0 ? v.loc : v.loc.replace(/^\S+ /, ''), text: v.text }, { type: 'page', text: '[s. 5]' }]);
    m.useLabTexts([{ work: '@away', loc: written[0].loc, blocks: blocks(written[0]) }, { work: '@away', loc: written[1].loc, blocks: blocks(written[1]) }, { work: '@away', loc: written[2].loc, why: 'no such place' }]);
    assert.equal(m.textsHeld(), held + 2);
    const half = warnings().join(' | ');
    assert.ok(half.includes(`${written[2].loc} (no such place)`) && !half.includes('Łk 4,16-30 '), half);
    m.useLabTexts([{ work: '@away', loc: written[2].loc, blocks: blocks(written[2]) }]);
    assert.deepEqual(warnings().filter((w) => w.includes('ozwiązani')), [], 'the solution is tried and reaches its goal');
    /* a wrong solution and an address beyond the verse are said now */
    const wrong = JSON.parse(JSON.stringify(q));
    wrong.sceneTask.solved.text = {};
    assert.equal(m.drawingReport(wrong).solved, false);
    const far = JSON.parse(JSON.stringify(q));
    far.drawing.world.segments = [{ id: 'far', text: 'lk', loc: 'Łk 4,17', words: [90, 95] }];
    assert.ok(m.drawingReport(far).problems.some((p) => p.includes('segments[0]')) || m.interactiveImportWarnings({ entities: [{ id: 'q', kinds: ['question'], data: far }], docs: [] }).some((p) => p.includes('segments[0]') || p.includes('segment')), 'an address beyond the verse');
    await m.readTextsOf(undefined, q);
    ok('import check: texts handed over by the service, what is away named with its reason, wrong solutions and addresses found');
  }

  console.log(`\napp-text-lab-check: ${passed} checks passed`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
