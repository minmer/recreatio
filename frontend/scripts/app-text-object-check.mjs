/**
 * 2026-12-22 — THE TEXT AS AN OBJECT OF THE WORKBENCH (WORKBENCH-ORDER.md §6.5, §6.6, §8; ledger G1–G4, G6–G8, K9, S2/S3 for texts),
 * without a browser and without a database:
 *   1. overlap: old kits keep cutting back; a kit with "overlap": true lets groups lie over each other; a group over itself merges
 *      (links and stones follow the merged piece); a learner's group follows its kind of mark (`MarkKind.overlap`);
 *   2. old states (stored before overlaps) are read as they were; the author's categories are prepared groups;
 *   3. the rule presets as expressions give the same words as the engine before (pinned at af4dd6d) on random states;
 *      a layer with its own expression ("words");
 *   4. the object: kinds at a place, options (kit → category → mark kind), properties, every step (mark with fields, connect across
 *      two objects over one run, remove — also the "give" pair —, write, set a.split / a.words / a field, find by expression and by
 *      form), undo by snapshot/load, members, valuesAt, env (members(), groups(), alike()), reveal, follow to the other object;
 *   5. the gestures as pure decisions (`classify`, `pinchStep`, `tapAt`) — every case of G1/G2;
 *   6. the view drawn (server markup): the three zoom levels (overview without words, reading with every word, close with one verse,
 *      its handles and notes), letters and lines of two groups on one word, "only this one", found, no inline style.
 *
 *   node scripts/app-text-object-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-text-object-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const textDir = join(process.cwd(), 'src/app/pages/motion/text');
const PINNED = 'af4dd6d2c';

/* the engine as it was before overlaps (pinned): its rule layers are the reference for the presets */
const oldDir = join(workspace, 'old');
await mkdir(oldDir);
for (const f of ['textRun.ts', 'textModel.ts']) {
  await writeFile(join(oldDir, f), execSync(`git show ${PINNED}:frontend/src/app/pages/motion/text/${f}`, { encoding: 'utf8', maxBuffer: 1 << 24 }));
}
const oldPlugin = {
  name: 'old-text',
  setup(b) {
    b.onResolve({ filter: /^\.\.?\// }, (args) => {
      if (dirname(args.importer) !== oldDir) return undefined;
      if (args.path === './textModel' || args.path === './textRun') return { path: join(oldDir, `${args.path.slice(2)}.ts`) };
      const base = resolve(textDir, args.path);
      for (const ext of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + ext)) return { path: base + ext };
      return { path: `${base}.ts` };
    });
  }
};

const entry = join(workspace, 'entry.tsx');
await writeFile(entry, `
export { readTextKit, readTextWorld, presetWords, TEXT_RULE_PRESETS, TEXT_OPTIONS_DEFAULT } from '${app}pages/motion/text/textModel';
export { TextRun, readTextState, textStateOf } from '${app}pages/motion/text/textRun';
export { textKitProblems } from '${app}pages/motion/text/textCheck';
export { TextObject, tapAt, otherEnd, takesWords, readTextAt, besidePieces, besideOf } from '${app}pages/motion/text/textBench';
export { lineBoxesOf, wordAtPoint, boxOfWord, edgeSpeed } from '${app}pages/motion/text/textHit';
export { benchGiven, benchWorld } from '${app}pages/motion/bench/useBench';
export { judge, readTargets } from '${app}pages/motion/bench/verdict';
export { readGoalLines } from '${app}pages/motion/scene/goal';
export { readBenchGiven } from '${app}cogita/sceneTask';
export { readBenchState } from '${app}cogita/benchStore';
export { classify, pinchStep, slopOf, GESTURE } from '${app}pages/motion/text/textGestures';
export { groupTone, ownColours } from '${app}pages/motion/text/textWords';
export { textObject, textObjects } from '${app}pages/motion/bench/objects/textObject';
export { TextView } from '${app}pages/motion/text/TextView';
export { TextLab } from '${app}pages/motion/text/TextLab';
export { makeRecord, isRecord } from '${app}pages/motion/expr';
export { layInside, layAcross, sidesOf, spread, linesOf } from '${app}pages/motion/text/textLines';
export { TextRun as OldRun } from '${oldDir.replace(/\\/g, '/')}/textRun';
export { readTextWorld as oldWorld } from '${oldDir.replace(/\\/g, '/')}/textModel';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
export const html = (C, props) => renderToStaticMarkup(createElement(C, props));
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), plugins: [oldPlugin],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});

globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const seeded = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const F = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/text-lab.json'), 'utf8'));
  const kit = F.kits[0];
  const texts = F.questions[0].drawing.world.texts;
  const world = (k, more = {}) => m.readTextWorld({ textKit: k, texts, ...more });
  const segsOf = (r) => r.state().segs.map((g) => `${g.cat ?? '-'}:${g.t}${g.a}-${g.b}`).join(' ');

  /* -- 1. overlap -------------------------------------------------------------------------------------------------------- */
  {
    const old = new m.TextRun(world(kit));
    old.mark('lk', 0, 3, 'act'); old.mark('lk', 2, 5, 'quote');
    assert.equal(segsOf(old), 'act:lk0-1 quote:lk2-5', 'an old kit (no "overlap") cuts the other piece back, as before');
    const k2 = { ...kit, overlap: true };
    assert.deepEqual(m.textKitProblems(k2), [], 'overlap: true is a clean kit');
    assert.ok(m.textKitProblems({ ...kit, overlap: 'yes' }).some((p) => p.includes('overlap')), 'overlap must be true or false');
    const r = new m.TextRun(world(k2));
    const a = r.mark('lk', 0, 3, 'act');
    const q = r.mark('lk', 2, 5, 'quote');
    assert.equal(segsOf(r), 'act:lk0-3 quote:lk2-5', 'two groups lie over each other');
    assert.deepEqual(r.segsAt('lk', 2).map((g) => g.cat), ['act', 'quote']);
    const end = r.mark('iz', 0, 2, null);
    r.link(q, end, 'citation');
    const a2 = r.mark('lk', 3, 7, 'act');
    assert.equal(a2, a, 'a group over itself becomes one piece (the first keeps its id)');
    assert.equal(segsOf(r).split(' ').filter((s) => s.startsWith('act')).join(' '), 'act:lk0-7');
    const b = r.mark('lk', 9, 10, 'quote');
    r.link(b, end, 'mirror');
    assert.ok(r.resize(b, 4, 10), 'a piece pulled over a piece of its own group');
    const qs = r.state().segs.filter((g) => g.cat === 'quote');
    assert.equal(qs.length, 1, 'merged');
    assert.deepEqual(r.state().links.map((l) => [l.kind, l.a === qs[0].id || l.b === qs[0].id]), [['citation', true], ['mirror', true]], 'links follow the merged piece');
    /* the null piece (a link's end) lies over a group that allows it */
    const n0 = r.mark('lk', 1, 1, null);
    assert.ok(n0 !== null && r.segsAt('lk', 1).length === 2);
    /* a learner's group follows its kind of mark */
    const g = new m.TextRun(world(kit));
    g.setOverlap((cat) => cat === 'free');
    g.setGroups(() => [{ id: 'free', name: 'Wolne', letter: 'W', kind: 'm' }, { id: 'tight', name: 'Ciasne', letter: 'C', kind: 'n' }]);
    g.mark('lk', 0, 4, 'free'); g.mark('lk', 3, 6, 'tight');
    assert.equal(segsOf(g), 'free:lk0-2 tight:lk3-6', 'a group whose kind says "overlap": false cuts back');
    g.mark('lk', 5, 8, 'free');
    assert.equal(segsOf(g), 'free:lk0-2 tight:lk3-4 free:lk5-8', 'the other one cuts back too where the one under it may not be overlapped');
    ok('overlap: old kits cut back; "overlap": true lets groups overlap; a group over itself merges, links follow; learner groups follow their kind');
  }

  /* -- 2. old states, prepared groups ------------------------------------------------------------------------------------- */
  {
    const r = new m.TextRun(world(kit));
    const stored = { segs: [{ id: 's1', t: 'lk', a: 0, b: 2, cat: 'act', note: '' }, { id: 's2', t: 'lk', a: 3, b: 5, cat: 'quote', note: 'x' }, { id: 's3', t: 'iz', a: 0, b: 1, cat: null, note: '' }],
      links: [{ id: 'l1', kind: 'citation', a: 's2', b: 's3', n: 1 }], builds: {}, layers: ['repeat'] };
    r.load(m.readTextState(JSON.parse(JSON.stringify(stored))));
    assert.deepEqual(JSON.parse(JSON.stringify(r.state())), stored, 'a state stored before overlaps reads back unchanged');
    const o = m.textObject({ id: 'tx', run: r });
    assert.deepEqual(o.prepared().map((x) => [x.id, x.name, x.letter, x.prepared]), [['act', 'Czynność', 'A', true], ['quote', 'Cytat', 'C', true], ['hear', 'Słuchacze', 'S', true]]);
    assert.deepEqual(o.members().map((x) => [x.group, x.at.at.mark, x.at.at.t, x.at.at.a, x.at.at.b]), [['act', 's1', 'lk', 0, 2], ['quote', 's2', 'lk', 3, 5]]);
    /* an old kit's layers are presets; a layer may carry its own expression */
    const k = m.readTextKit({ ...kit, ruleLayers: [...kit.ruleLayers, { id: 'long', words: 'len(it.word) >= 9', show: 'underline' }] });
    assert.equal(k.layers.find((l) => l.id === 'repeat').words, 'it.repeats >= 2');
    assert.equal(k.layers.find((l) => l.id === 'shared').words, "any(it.links, it.kind == 'citation' && it.shared)");
    const rl = new m.TextRun(m.readTextWorld({ textKit: { ...kit, ruleLayers: [{ id: 'long', words: 'len(it.word) >= 9', show: 'underline' }] }, texts }));
    const long = rl.layerWords('long').map((h) => rl.text(h.t).verses.flatMap((v) => v.spans.map(([x, y]) => v.text.slice(x, y)))[h.w]);
    assert.ok(long.length > 0 && long.every((w) => w.length >= 9), `own expression: ${long.join(' ')}`);
    assert.ok(m.textKitProblems({ ...kit, ruleLayers: [{ id: 'bad', words: 'it.word ==' }] }).some((p) => p.includes('bad')), 'a layer expression that does not compile is named');
    assert.ok(m.textKitProblems({ ...kit, ruleLayers: [{ id: 'who', words: 'a.form == it.form' }] }).some((p) => p.includes('"a"') || p.includes('„a”')), 'a layer reading another name is named');
    ok('old states read unchanged; kit categories are prepared groups; layers: presets and own expressions, their mistakes named');
  }

  /* -- 3. presets = the engine before ------------------------------------------------------------------------------------ */
  {
    const rnd = seeded(20261222);
    const oldW = m.oldWorld({ textKit: kit, texts });
    const newW = world(kit);
    const kitBy = { ...kit, ruleLayers: kit.ruleLayers.map((l) => ({ ...l, id: `${l.id}F`, by: 'form' })).concat(kit.ruleLayers.map((l) => ({ ...l, of: undefined, id: `${l.id}Any` }))) };
    const oldB = m.oldWorld({ textKit: kitBy, texts });
    const newB = world(kitBy);
    let compared = 0;
    for (let round = 0; round < 60; round += 1) {
      const pairs = [[new m.OldRun(oldW), new m.TextRun(newW)], [new m.OldRun(oldB), new m.TextRun(newB)]];
      for (const [o, n] of pairs) {
        const ids = [];
        for (let k = 0; k < 6; k += 1) {
          const t = texts[Math.floor(rnd() * texts.length)];
          const words = n.text(t.id).words;
          const a = Math.floor(rnd() * words); const b = Math.min(words - 1, a + Math.floor(rnd() * 6));
          const cat = [null, 'act', 'quote'][Math.floor(rnd() * 3)];
          const x = o.mark(t.id, a, b, cat); const y = n.mark(t.id, a, b, cat);
          assert.equal(x, y, 'the same pieces (a kit without overlap behaves as before)');
          if (x !== null) ids.push(x);
        }
        for (let k = 0; k + 1 < ids.length; k += 2) {
          const kind = rnd() < 0.7 ? 'citation' : 'mirror';
          assert.equal(o.link(ids[k], ids[k + 1], kind), n.link(ids[k], ids[k + 1], kind));
        }
        assert.deepEqual(JSON.parse(JSON.stringify(n.state())), JSON.parse(JSON.stringify(o.state())));
        for (const l of n.world.kit.layers) {
          assert.deepEqual(n.layerWords(l.id).map((h) => `${h.t}${h.w}`), o.layerWords(l.id).map((h) => `${h.t}${h.w}`), `layer ${l.id} (${l.words}) round ${round}`);
          compared += 1;
        }
        for (const l of n.state().links) assert.equal(n.sharedOf(l.id), o.sharedOf(l.id));
      }
    }
    ok(`presets as expressions = the engine of ${PINNED} on 120 random states (${compared} layer results, by headword and as written, with and without "of")`);
  }

  /* -- 4. the object ---------------------------------------------------------------------------------------------------- */
  const groups = [
    { id: 'g1', kind: 'bench-base#group', name: 'Ubodzy', color: 'v2', letter: 'U' },
    { id: 'g2', kind: 'bench-base#group', name: 'Wolność', color: '#aa3377', letter: 'W' },
    { id: 'g3', kind: 'strict', name: 'Ścisła', color: 'warn', letter: 'Ś' }
  ];
  const marks = new Map([
    ['bench-base#group', { ref: 'bench-base', id: 'group', label: 'Grupa', takes: ['word', 'phrase', 'verse'], look: {}, named: 'learner', overlap: true, max: 12, fields: [], options: ['give', 'noteOn', 'remove'] }],
    ['strict', { ref: 'x', id: 'strict', label: 'Ścisła', takes: ['word'], look: {}, named: 'learner', overlap: false, max: 12, fields: [], options: ['remove'] }]
  ]);
  const run = new m.TextRun(world(kit));
  const [L, I, I58] = m.textObjects(run, { prefix: 'tx', groups: () => groups, marks });
  assert.deepEqual([L.id, I.id, I58.id], ['tx:lk', 'tx:iz', 'tx:iz58']);
  assert.ok(L.View === m.TextView, 'its view');
  const A = (o, at) => ({ object: o.id, at });
  const verse = run.text('lk').verses[2];
  {
    assert.deepEqual(L.kindsAt(A(L, { t: 'lk', a: 3, b: 3 })), ['word']);
    assert.deepEqual(L.kindsAt(A(L, { t: 'lk', a: 3, b: 5 })), ['phrase']);
    assert.deepEqual(L.kindsAt(A(L, { t: 'lk', a: verse.start, b: verse.start + verse.spans.length - 1 })), ['verse', 'phrase']);
    assert.deepEqual(L.kindsAt(A(L, { t: 'lk', a: 0, b: 99999 })), []);
    assert.deepEqual(L.options(A(L, { t: 'lk', a: 3, b: 3 })), ['markIn', 'same', 'noteOn'], 'a word: the defaults');
    /* mark with fields */
    assert.ok(L.perform({ mark: 'a', in: 'who', fields: { why: "'ubodzy'" } }, { a: [A(L, { t: 'lk', a: 3, b: 5 })], who: 'g1' }));
    const s = run.state().segs.find((g) => g.cat === 'g1');
    assert.deepEqual(s.fields, { why: 'ubodzy' });
    assert.deepEqual(L.kindsAt(A(L, { mark: s.id })), ['mark', 'bench-base#group']);
    assert.deepEqual(L.options(A(L, { mark: s.id })), ['give', 'noteOn', 'remove'], 'a mark: the options of its kind of mark');
    assert.deepEqual(L.valuesAt(A(L, { mark: s.id })).from, 3);
    assert.equal(L.valuesAt(A(L, { mark: s.id })).words, 3);
    assert.deepEqual(L.members().map((x) => [x.group, x.at.at.a, x.at.at.b, x.fields?.why]), [['g1', 3, 5, 'ubodzy']]);
    /* overlap by the kind of mark: g1 and g2 overlap; g3 (overlap false) cuts back */
    assert.ok(L.perform({ mark: 'a', in: 'who' }, { a: [A(L, { t: 'lk', a: 4, b: 7 })], who: 'g2' }));
    assert.deepEqual(run.segsAt('lk', 4).map((g) => g.cat).sort(), ['g1', 'g2']);
    const snap = L.snapshot();
    assert.ok(L.perform({ mark: 'a', in: 'who' }, { a: [A(L, { t: 'lk', a: 5, b: 5 })], who: 'g3' }));
    assert.deepEqual(run.segsAt('lk', 5).map((g) => g.cat), ['g3'], 'a strict group lies alone');
    L.load(snap);
    assert.deepEqual(run.segsAt('lk', 5).map((g) => g.cat).sort(), ['g1', 'g2'], 'undo by snapshot/load');
    /* properties, words */
    const props = L.properties(A(L, { mark: s.id }));
    assert.equal(props[0].label, 'Ubodzy');
    assert.ok(L.words(A(L, { mark: s.id })).startsWith('Łk 4,16'));
    /* connect across two objects over one run; follow */
    const before = run.state().links.length;
    assert.ok(L.perform({ connect: ['a', 'b'], as: 'kind' }, { a: [A(L, { mark: s.id })], b: [A(I, { t: 'iz', a: 0, b: 2 })], kind: 'citation' }));
    assert.equal(run.state().links.length, before + 1);
    const link = run.state().links.at(-1);
    const other = m.otherEnd(L, link.id, s.id);
    assert.equal(other.object, 'tx:iz', 'the other end lies in the other object');
    let seen = null;
    const stop = I.onReveal((x) => { seen = x; });
    I.reveal(other);
    assert.equal(seen?.kind, 'mark');
    stop();
    assert.deepEqual(L.kindsAt(A(L, { link: link.id })), ['link', 'citation']);
    assert.deepEqual(L.options(A(L, { link: link.id })), ['remove']);
    /* write */
    assert.ok(L.perform({ write: 'a', text: 'note' }, { a: [A(L, { mark: s.id })], note: 'ubodzy = cel' }));
    assert.equal(run.seg(s.id).note, 'ubodzy = cel');
    /* set: a.words by expression, a.split by a place, a field */
    assert.ok(L.perform({ set: { 'a.words': '[a.from, a.to + 1]' } }, { a: [A(L, { mark: s.id })] }));
    assert.deepEqual([run.seg(s.id).a, run.seg(s.id).b], [3, 6]);
    assert.ok(L.perform({ set: { 'a.split': 'at' } }, { a: [A(L, { mark: s.id })], at: [A(L, { t: 'lk', a: 5, b: 5 })] }));
    assert.deepEqual(run.state().segs.filter((g) => g.cat === 'g1').map((g) => [g.a, g.b]), [[3, 4], [5, 6]]);
    assert.ok(L.perform({ set: { 'a.sure': "'tak'" } }, { a: [A(L, { mark: s.id })] }));
    assert.equal(run.seg(s.id).fields.sure, 'tak');
    /* remove: words out of the groups, a link, a whole group */
    assert.ok(L.perform({ remove: 'a' }, { a: [A(L, { link: link.id })] }));
    assert.equal(run.state().links.length, before);
    assert.ok(L.perform({ remove: 'a' }, { a: [A(L, { group: 'g2' })] }));
    assert.equal(run.state().segs.filter((g) => g.cat === 'g2').length, 0);
    ok('object: kinds, options (default, kind of mark, link), mark with fields, overlap by kind, snapshot/load, connect across objects, follow, write, set, remove');
  }
  {
    /* "give": mark into the other group, then remove from this one — with overlap (a twin takes over) and without (recoloured) */
    const r = new m.TextRun(world(kit));
    const [o] = m.textObjects(r, { prefix: 'g', apart: false, groups: () => groups, marks });
    const s = r.mark('lk', 10, 12, 'g1');
    const e = r.mark('iz', 0, 1, null);
    r.link(s, e, 'citation');
    const give = [{ mark: 'a', in: 'who' }, { remove: 'a' }];
    const names = { a: [{ object: o.id, at: { mark: s, g: 'g1' } }], who: 'g2' };
    for (const step of give) assert.ok(o.perform(step, names));
    assert.deepEqual(r.state().segs.filter((g) => g.t === 'lk').map((g) => [g.cat, g.a, g.b]), [['g2', 10, 12]], 'given: only the other group');
    const twin = r.state().segs.find((g) => g.cat === 'g2');
    assert.ok(r.state().links.some((l) => l.a === twin.id || l.b === twin.id), 'the link went over to it');
    const r2 = new m.TextRun(world(kit));
    const [o2] = m.textObjects(r2, { prefix: 'h', apart: false });
    const s2 = r2.mark('lk', 10, 12, 'act');
    for (const step of give) assert.ok(o2.perform(step, { a: [{ object: o2.id, at: { mark: s2, g: 'act' } }], who: 'quote' }));
    assert.deepEqual(r2.state().segs.map((g) => [g.id, g.cat]), [[s2, 'quote']], 'an old kit: the piece is recoloured, the remove leaves it');
    ok('give = mark into the other group + remove: a twin takes the links (overlap), or the piece is recoloured (old kits)');
  }
  {
    /* SCREEN §10.2 — two UNMARKED words linked: before, `settle()` tidied the first bare piece away while the second was made, so the
       link failed (reproduced at a69ce24: perform → false, no piece, no link). Now both pieces and the link are ONE step (one undo). */
    for (const k of [kit, { ...kit, overlap: true }]) {
      const r = new m.TextRun(world(k));
      const [o, oi] = m.textObjects(r, { prefix: 'b' });
      const A2 = (x, at) => ({ object: x.id, at });
      const conn = (a, b) => o.perform({ connect: ['a', 'b'], as: 'kind' }, { a: [a], b: [b], kind: 'citation' });
      assert.ok(conn(A2(o, { t: 'lk', a: 1, b: 1 }), A2(o, { t: 'lk', a: 5, b: 5 })), 'two bare words in one text are linked');
      assert.equal(r.state().links.length, 1);
      assert.deepEqual(r.state().segs.map((g) => [g.t, g.a, g.b, g.cat]), [['lk', 1, 1, null], ['lk', 5, 5, null]], 'both pieces stand');
      assert.ok(r.canUndo() && r.undo() && r.state().segs.length === 0 && r.state().links.length === 0 && !r.canUndo(), 'one entry of undo takes all of it away');
      assert.ok(r.redo() && r.state().links.length === 1, 'and redo brings it back');
      /* across two objects over one run, both bare */
      assert.ok(conn(A2(o, { t: 'lk', a: 20, b: 21 }), A2(oi, { t: 'iz', a: 3, b: 3 })), 'two bare places in two objects are linked');
      assert.equal(o.links().length, 2, 'given by the object of the first end');
      /* a marked word to a bare word */
      const mk = r.mark('lk', 30, 31, 'act');
      assert.ok(conn(A2(o, { mark: mk }), A2(o, { t: 'lk', a: 40, b: 40 })), 'a mark to a bare word');
      assert.equal(r.state().links.length, 3);
      /* what cannot be made changes nothing (no piece left behind, no entry of undo) */
      const before = JSON.stringify(r.state());
      const undoBefore = r.canUndo();
      assert.equal(conn(A2(o, { t: 'lk', a: 50, b: 50 }), A2(o, { t: 'lk', a: 50, b: 50 })), false, 'a word to itself: no link');
      assert.equal(JSON.stringify(r.state()), before, 'and no piece left behind');
      assert.equal(r.canUndo(), undoBefore);
      /* each link has its own address; several at one word */
      assert.ok(conn(A2(o, { t: 'lk', a: 1, b: 1 }), A2(o, { t: 'lk', a: 9, b: 9 })), 'a second link at the same word');
      const ats = o.links().map((l) => l.at);
      assert.equal(new Set(ats.map((x) => x.at.link)).size, ats.length, 'every link its own address');
      assert.ok(ats.every((x) => x.object === o.id && o.kindsAt(x).includes('link')), 'its address is a link of this object');
      /* removed one by one, by the remove step (the link kind's option) */
      assert.ok(o.perform({ remove: 'a' }, { a: [ats.at(-1)] }));
      assert.ok(r.state().links.every((l) => l.id !== ats.at(-1).at.link) && r.state().segs.some((g) => g.a === 1), 'only that link went; the word keeps its other link');
    }
    /* a link kind the task does not offer: refused, nothing made */
    const r = new m.TextRun(m.readTextWorld({ textKit: kit, texts, offer: { linkKinds: ['mirror'] } }));
    assert.equal(r.connect({ t: 'lk', a: 1, b: 1 }, { t: 'lk', a: 2, b: 2 }, 'citation'), null);
    assert.equal(r.state().segs.length, 0);
    ok('SCREEN §10.2: two bare words (also across two objects, also mark → bare word) linked in one step, one undo; refused: nothing left; own address per link, removed one by one');
  }
  {
    /* links() (WB-FRAME-24): both ends as addresses, each link once across the objects over one run; linked() and the answer see them */
    const r = new m.TextRun(world({ ...kit, overlap: true }));
    const objs = m.textObjects(r, { prefix: 'k', groups: () => groups, marks });
    const [K, KI, K58] = objs;
    const lk18 = r.text('lk').verses[2].start;
    const quote = r.mark('lk', lk18, lk18 + 3, 'g1');
    const source = r.mark('iz', 0, 3, null);
    assert.ok(r.link(quote, source, 'citation') !== null);
    assert.equal(r.link(r.mark('lk', lk18 + 10, lk18 + 11, 'g2'), r.mark('lk', lk18 + 14, lk18 + 15, null), 'mirror') !== null, true);
    assert.deepEqual(objs.map((o) => o.links().length), [2, 0, 0], 'given by the object that shows the first end, once across the family');
    const cite = K.links().find((l) => l.kind === 'citation');
    assert.deepEqual(cite.a, { object: 'k:lk', at: { mark: quote, g: 'g1', t: 'lk', a: lk18, b: lk18 + 3 } });
    assert.deepEqual(cite.b, { object: 'k:iz', at: { mark: source, g: null, t: 'iz', a: 0, b: 3 } }, 'the other end in the other object');
    assert.deepEqual(KI.links(), []);
    /* one object over all texts gives them all */
    const [all] = m.textObjects(new m.TextRun(world({ ...kit, overlap: true })), { prefix: 'one', apart: false });
    all.load(K.snapshot());
    assert.equal(all.links().length, 2);
    assert.ok(all.links().every((l) => l.a.object === 'one' && l.b.object === 'one'));
    /* a piece of its own group laid over the quote: the merged piece keeps the link */
    r.mark('lk', lk18 + 2, lk18 + 5, 'g1');
    assert.deepEqual(K.links().find((l) => l.kind === 'citation').a.at, { mark: quote, g: 'g1', t: 'lk', a: lk18, b: lk18 + 5 });
    r.resize(quote, lk18, lk18 + 3);
    /* the verdict: linked(quote, source, kind) over benchWorld */
    const bench = { objects: new Map(objs.map((o) => [o.id, o])), groups };
    const given = m.benchGiven(bench);
    assert.equal(given.links.length, 2, 'benchGiven: each link once');
    /* (2026-12-24: a link's own address `at` is the bench's, for choosing it; the answer keeps kind and ends) */
    assert.deepEqual(m.readBenchGiven(JSON.parse(JSON.stringify(given))).links, given.links.map(({ at, ...l }) => l), 'the answer keeps the links as they were given');
    const targets = m.readTargets([{ id: 'quote', places: [{ text: 'lk', loc: 'Łk 4,18', words: [1, 4] }] }, { id: 'source', places: [{ text: 'iz', loc: 'Iz 61,1', words: [1, 4] }] }]);
    const verdictOf = (when) => m.judge({ lines: m.readGoalLines([{ id: 'l', when }]), targets, world: m.benchWorld(bench) }).lines[0].verdict;
    /* 2026-12-26: a piece at the right place without a group, or in another's group — the line says it; a line about links does not */
    const strayOf = (when, list = targets) => m.judge({ lines: m.readGoalLines([{ id: 'l', when }]), targets: list, world: m.benchWorld(bench) }).lines[0].stray;
    assert.equal(strayOf("made('source')"), 'noGroup', 'the source is marked, without a group');
    assert.equal(strayOf("made('quote')"), null, 'right: nothing to say');
    assert.equal(strayOf("linked('quote', 'source', 'mirror') >= 1"), null, 'a line about links needs no group');
    assert.deepEqual(objs.map((o) => o.loose().length), [1, 1, 0], 'loose(): each piece without a group, given by its object');
    assert.equal(verdictOf("linked('quote', 'source', 'citation') >= 1"), 'right', 'linked() sees the learner\'s link');
    assert.equal(verdictOf("linked('source', 'quote') == 1"), 'right', 'either way round, any kind');
    assert.notEqual(verdictOf("linked('quote', 'source', 'mirror') >= 1"), 'right', 'not of another kind');
    assert.ok(r.unlink(r.state().links.find((l) => l.kind === 'citation').id));
    assert.notEqual(verdictOf("linked('quote', 'source') >= 1"), 'right', 'the link taken away: no longer linked');
    assert.equal(K58.links().length, 0);
    ok('links(): both ends as addresses (across objects), once across the family; benchGiven, the stored answer and linked() see them');
  }
  {
    /* stored states: an old text-lab bench (version 1) read as one object keeps everything; junk gives the author's start; an empty
       state stays empty; a family keeps the run once (the first object), the others say who keeps it; old forms stay readable */
    const authored = { textKit: kit, texts, structures: F.questions[0].drawing.world.structures, segments: [{ id: 'auth', text: 'lk', loc: 'Łk 4,16', words: [1, 2], cat: 'act' }] };
    const r1 = new m.TextRun(m.readTextWorld(authored));
    const q = r1.mark('lk', 20, 24, 'quote');
    const e = r1.mark('iz', 0, 3, null);
    assert.ok(r1.link(q, e, 'citation') !== null);
    assert.ok(r1.note(q, 'z Izajasza'));
    assert.ok(r1.stack('tower', q) && r1.stack('tower', 'auth'));
    assert.ok(r1.layer('repeat', true));
    const built = JSON.parse(JSON.stringify(r1.state()));
    assert.ok(built.segs.length === 3 && built.links.length === 1 && built.builds.tower.length === 2 && built.layers.length === 1, JSON.stringify(built));
    /* version 1 as a text lab stored it (liveRun.worldSnapshot): { sign, shot: { things: [], text } } */
    const v1 = m.readBenchState(JSON.parse(JSON.stringify({ sign: 'lab', shot: { things: [], text: built }, at: 5 })), 'lab', 'tx');
    assert.ok(v1 !== null && v1.v === 2 && v1.objects.tx !== undefined, 'benchStore reads the old shot as one object');
    const r2 = new m.TextRun(m.readTextWorld(authored));
    const [o2] = m.textObjects(r2, { prefix: 'tx', apart: false });
    o2.load(v1.objects.tx);
    assert.deepEqual(JSON.parse(JSON.stringify(r2.state())), built, 'an old text-lab bench: every mark, link, note, build and layer kept');
    assert.deepEqual(m.textStateOf({ things: [], text: built }), m.readTextState(built));
    /* junk gives the author's start (with the author's piece), never an empty text; a real empty state stays empty */
    const start = JSON.parse(JSON.stringify(new m.TextRun(m.readTextWorld(authored)).state()));
    assert.ok(start.segs.some((g) => g.id === 'auth'), "the start has the author's piece");
    for (const junk of [{ foo: 1 }, { things: [] }, { things: [{ id: 'a', kind: 'b' }] }, { text: 7 }, 'segs', 42, null, []]) {
      o2.load(junk);
      assert.deepEqual(JSON.parse(JSON.stringify(r2.state())), start, `junk ${JSON.stringify(junk)}: the author's start`);
    }
    assert.equal(m.readTextState({ foo: 1 }), null);
    assert.equal(m.readTextState({ things: [], text: built }), null, 'a wrapped shot is no state by itself');
    o2.load({ segs: [], links: [], builds: {}, layers: [] });
    assert.deepEqual(JSON.parse(JSON.stringify(r2.state())), { segs: [], links: [], builds: {}, layers: [] }, 'a real empty state stays empty');
    o2.load(built);
    o2.load({ segs: [] });
    assert.equal(r2.state().segs.length, 0, 'a state with only some of its keys is a state');
    /* a family keeps the run once */
    const r3 = new m.TextRun(m.readTextWorld(authored));
    const fam = m.textObjects(r3, { prefix: 'f' });
    fam[0].load(built);
    const snaps = fam.map((o) => o.snapshot());
    assert.deepEqual(snaps[0], built, 'the first keeps the whole state');
    assert.deepEqual(snaps.slice(1), [{ keptBy: 'f:lk' }, { keptBy: 'f:lk' }], 'the others say who keeps it');
    const size = JSON.stringify(snaps).length;
    assert.ok(size < JSON.stringify(built).length + 80, `stored once (${size} characters for three objects)`);
    /* as the bench stores and loads it (in any order), and undo (snapshots of all, then loads of all) */
    const stored = JSON.parse(JSON.stringify(Object.fromEntries(fam.map((o, i) => [o.id, snaps[i]]))));
    const r4 = new m.TextRun(m.readTextWorld(authored));
    const fam4 = m.textObjects(r4, { prefix: 'f' });
    for (const o of [...fam4].reverse()) o.load(stored[o.id]);
    assert.deepEqual(JSON.parse(JSON.stringify(r4.state())), built, 'loaded back, the references in any order');
    const before = fam4.map((o) => JSON.stringify(o.snapshot()));
    r4.mark('lk', 40, 41, 'act');
    assert.notDeepEqual(JSON.parse(JSON.stringify(r4.state())), built);
    assert.deepEqual(fam4.slice(1).map((o, i) => JSON.stringify(o.snapshot()) === before[i + 1]), [true, true], 'only the keeper changes (one undo entry holds the state once)');
    fam4.forEach((o, i) => o.load(JSON.parse(before[i])));
    assert.deepEqual(JSON.parse(JSON.stringify(r4.state())), built, 'undo by the bench: the keeper restores, the references wait');
    /* a state of before (every object a whole copy) is read as it is */
    const r5 = new m.TextRun(m.readTextWorld(authored));
    const fam5 = m.textObjects(r5, { prefix: 'f' });
    for (const o of fam5) o.load(JSON.parse(JSON.stringify(built)));
    assert.deepEqual(JSON.parse(JSON.stringify(r5.state())), built, 'whole copies in every object (stored before) still read');
    /* objects made again over the same run: the new ones keep it, not those of the earlier making */
    const again = m.textObjects(r5, { prefix: 'g' });
    assert.deepEqual(again.map((o) => o.snapshot()).slice(1), [{ keptBy: 'g:lk' }, { keptBy: 'g:lk' }]);
    assert.deepEqual(again[0].snapshot(), built);
    /* one object alone keeps its own run */
    assert.deepEqual(o2.snapshot(), JSON.parse(JSON.stringify(r2.state())));
    /* leaving: an object takes out only its own place in the family — made again under the same ids, the new ones keep theirs */
    const r6 = new m.TextRun(m.readTextWorld(authored));
    const old6 = m.textObjects(r6, { prefix: 'd' });
    old6[0].load(built);
    const new6 = m.textObjects(r6, { prefix: 'd' });
    for (const o of old6) o.dispose();
    assert.deepEqual(new6.map((o) => o.snapshot()), [built, { keptBy: 'd:lk' }, { keptBy: 'd:lk' }], 'objects of an earlier making, gone, take nothing with them');
    assert.ok(new6[0].members().length === 2 && new6[0].links().length === 1, 'the new first still hands its pieces and links');
    new6[0].dispose();
    assert.deepEqual(new6.slice(1).map((o) => o.snapshot()), [built, { keptBy: 'd:iz' }], 'the first gone: the next keeps the run, still once');
    ok('stored states: an old text-lab bench keeps everything; junk gives the start; an empty state stays empty; a family stores the run once');
  }
  {
    /* find */
    const r = new m.TextRun(world(kit));
    const [o] = m.textObjects(r, { prefix: 'f', apart: false });
    const at = (x) => x.at;
    const ksiege = o.find('księgę').map(at);
    assert.equal(ksiege.length, 3, `"księgę" three times: ${JSON.stringify(ksiege)}`);
    assert.deepEqual(o.find('ksi').map(at).length >= 3, true, 'a beginning of one word');
    const phrase = o.find('rok łaski');
    assert.ok(phrase.length === 2 && phrase.every((x) => x.at.b - x.at.a === 1) && new Set(phrase.map((x) => x.at.t)).size === 2, 'a phrase gives ranges (Łk 4,19 and Iz 61,2)');
    const w0 = ksiege[0];
    const same = o.find('it.form == a.form', { a: [{ object: o.id, at: w0 }] });
    assert.equal(same.length, 3, 'an expression over it and a');
    assert.equal(o.find("contains(lower(it.word), lower(q))", { q: 'KSIĘ' }).length >= 3, true, 'the find tool of bench-text');
    const all = r.world.texts.reduce((n, t) => n + t.words, 0);
    assert.equal(o.find('1').length, all, '"1" finds every place');
    assert.deepEqual(o.find('   '), []);
    /* env: the language of goals sees groups and members */
    o.learn(groups);
    r.mark('lk', 0, 2, 'g1');
    const env = o.env({ groups, members: o.members() });
    const fn = env.functions;
    assert.ok(fn.has('members') && fn.has('groups') && fn.has('alike'));
    const e = r.compileOver("count(members('g1')) == 1 && any(groups(), it.name == 'Ubodzy' && it.members == 1)");
    assert.ok(!('error' in e), JSON.stringify(e));
    assert.equal(e.run(env.names), 1);
    ok('find: by form, by beginning, a phrase, an expression over it and a, "1"; env: members(), groups(), alike()');
  }

  /* -- 5. gestures ------------------------------------------------------------------------------------------------------- */
  {
    const P = (kind, pts, o = {}) => m.classify({ kind, fingers: o.fingers ?? 1, points: pts.map(([x, y, t]) => ({ x, y, t })), ended: o.ended ?? false, marking: o.marking ?? false });
    assert.equal(P('touch', [[0, 0, 0], [30, 2, 40]], { marking: true }), 'mark', 'a tool that marks: sideways marks');
    assert.equal(P('touch', [[0, 0, 0], [3, 30, 40]], { marking: true }), 'mark', 'a tool that marks: up or down marks too (2026-12-25: from the first word straight to the last)');
    assert.equal(P('touch', [[0, 0, 0], [30, 2, 40]]), 'scroll', 'without a tool a finger scrolls');
    assert.equal(P('mouse', [[0, 0, 0], [30, 2, 40]]), 'range', 'without a tool a mouse takes a range');
    assert.equal(P('mouse', [[0, 0, 0], [30, 30, 40]], { marking: true }), 'mark');
    assert.equal(P('touch', [[0, 0, 0], [30, 2, 40]], { fingers: 2, marking: true }), 'zoom', 'two fingers always zoom and scroll');
    assert.equal(P('touch', [[0, 0, 0], [2, 1, 120]], { ended: true }), 'tap');
    assert.equal(P('touch', [[0, 0, 0], [2, 1, 120]]), 'pending');
    /* 2026-12-24 (MAP-USE-ORDER §4 "Finger and mouse") — was: a long press takes a range ('hold'); now a slow tap is a tap and holding
       means nothing; a finger may wander 10 px, a mouse 4 px, and the same limit starts a drag (nothing falls in between) */
    assert.equal(P('touch', [[0, 0, 0], [1, 1, 1500]], { ended: true }), 'tap', 'a slow tap is a tap');
    assert.equal(P('touch', [[0, 0, 0], [1, 1, 500]]), 'pending', 'a finger resting does not begin anything');
    assert.equal(P('touch', [[0, 0, 0], [1, 1, 450], [3, 40, 500]]), 'scroll', 'a finger that rested, then moved: it scrolls, no word is chosen');
    assert.equal(P('touch', [[0, 0, 0], [0, 9.5, 60]], { ended: true }), 'tap', 'a finger that wandered under 10 px taps');
    assert.equal(P('touch', [[0, 0, 0], [0, 10.5, 60]], { ended: true }), 'scroll', 'beyond 10 px a finger scrolls (the same limit) — never a word');
    assert.equal(P('mouse', [[0, 0, 0], [3.5, 0, 60]], { ended: true }), 'tap', 'a mouse that moved under 4 px clicks');
    assert.equal(P('mouse', [[0, 0, 0], [4.5, 0, 60]]), 'range', 'beyond 4 px a mouse drags');
    assert.equal(m.slopOf('touch') === 10 && m.slopOf('mouse') === 4 && m.slopOf('pen') === 4, true, 'the limit by the pointerType of the event');
    assert.equal(P('mouse', [[0, 0, 0], [1, 1, 900]], { ended: true }), 'tap', 'a mouse never holds');
    assert.equal(P('touch', [[0, 0, 0], [24, 18, 40]], { marking: true }), 'mark', 'under 40° from the line: still sideways');
    assert.equal(P('touch', [[0, 0, 0], [20, 20, 40]], { marking: true }), 'mark', 'a tool that marks: aslant too');
    assert.equal(P('pen', [[0, 0, 0], [0, 30, 40]], { marking: true }), 'mark', 'a pen with a tool that marks: down marks');
    assert.equal(P('touch', [[0, 0, 0], [0, 30, 40]]), 'scroll', 'without a tool a finger still scrolls up and down');
    assert.deepEqual([m.pinchStep(100, 140), m.pinchStep(100, 70), m.pinchStep(100, 110), m.pinchStep(0, 50)], [1, -1, 0, 0]);
    assert.equal(m.takesWords(['word', 'mark']), true);
    assert.equal(m.takesWords(['mark']), false);
    /* what a tap takes */
    const r = new m.TextRun(world({ ...kit, overlap: true }));
    const s1 = r.mark('lk', 2, 4, 'act');
    const s2 = r.mark('lk', 3, 6, 'quote');
    const tap = (w, o) => { const d = m.tapAt(r, 'x', 'lk', w, { takes: null, group: null, selected: [], ...o }); return [d.act, d.at.at.mark ?? `${d.at.at.a}-${d.at.at.b}`]; };
    assert.deepEqual(tap(0), ['select', '0-0'], 'nothing in hand, a free word: the word is chosen');
    assert.deepEqual(tap(3), ['select', s1], 'nothing in hand, a marked word: its piece');
    assert.deepEqual(tap(3, { selected: [{ object: 'x', at: { mark: s1 } }] }), ['select', s2], 'a tap again: the next piece');
    assert.deepEqual(tap(3, { selected: [{ object: 'x', at: { mark: s2 } }] }), ['select', '3-3'], 'then the word itself');
    assert.deepEqual(tap(3, { takes: ['word', 'phrase'], group: 'quote' }), ['select', s2], 'with a group in hand a word of that group chooses its piece');
    assert.deepEqual(tap(1, { takes: ['word', 'phrase'], group: 'quote' }), ['apply', '1-1'], 'otherwise the tool takes the word');
    assert.deepEqual(tap(2, { takes: ['mark'] }), ['apply', s1], 'a tool on marks takes the piece');
    assert.deepEqual(tap(0, { takes: ['mark'] }), ['apply', '0-0'], 'no piece: the word (the bench says why not)');
    const rv = new m.TextRun(world({ ...kit, unit: 'verse' }));
    const v0 = rv.text('lk').verses[0];
    assert.deepEqual(m.tapAt(rv, 'x', 'lk', 2, { takes: ['verse'], group: null, selected: [] }).at.at, { t: 'lk', a: 0, b: v0.spans.length - 1 }, 'a kit by verses: a tap takes the verse');
    ok('gestures: with a tool one finger marks in every direction, a finger scrolls / a mouse ranges without, two fingers zoom, tap, hold; what a tap takes');
  }

  /* -- 5b. 2026-12-25: which word a finger means (never a gap), cut and join, a handle pulled into its own group ------------- */
  {
    /* two lines of three words: line 0 at y 0–20, line 1 at y 36–56; 6 px between words */
    const B = (w, l, r, t) => ({ w, l, r, t, b: t + 20 });
    const lines = m.lineBoxesOf([B(4, 36, 90, 36), B(0, 0, 40, 0), B(2, 66, 120, 0), B(1, 46, 60, 0), B(3, 0, 30, 36), B(5, 96, 140, 36)]);
    assert.deepEqual(lines.map((l) => l.words.map((b) => b.w)), [[0, 1, 2], [3, 4, 5]], 'boxes grouped into lines, words from the left');
    const at = (x, y, o) => { const h = m.wordAtPoint(lines, x, y, o); return h === null ? null : `${h.w}@${h.line}`; };
    assert.equal(at(50, 10), '1@0', 'on a word: that word');
    assert.deepEqual([at(42, 10), at(44, 10)], ['0@0', '1@0'], 'in the gap between two words: the nearer one (cut in its middle)');
    assert.deepEqual([at(50, 27), at(50, 29)], ['1@0', '4@1'], 'between two lines: the nearer line');
    assert.deepEqual([at(500, 10), at(-20, 46)], ['2@0', '3@1'], 'beside a line: its last or first word');
    assert.deepEqual([at(50, -80), at(50, 900)], ['1@0', '4@1'], 'above or below the text: the first or the last line');
    assert.equal(m.wordAtPoint([], 1, 1), null, 'no words: nothing');
    const calm = { lineStick: 0.3, wordStick: 6 };
    assert.equal(at(50, 31, { ...calm, prev: { w: 1, line: 0 } }), '1@0', 'a finger a little into the next line\'s room: the end stays on its line');
    assert.equal(at(50, 35, { ...calm, prev: { w: 1, line: 0 } }), '4@1', 'clearly on the next line: it goes there');
    assert.equal(at(64, 10, { ...calm, prev: { w: 1, line: 0 } }), '1@0', 'a few px past the word: it stays on its word');
    assert.equal(at(67, 10, { ...calm, prev: { w: 1, line: 0 } }), '2@0', 'into the next word: it goes there');
    /* a word of one letter between two long ones: its whole box reaches it, from either side (the stickiness covers gaps only) */
    const tiny = m.lineBoxesOf([B(0, 0, 40, 0), B(1, 44, 48, 0), B(2, 52, 90, 0)]);
    const tinyAt = (x, prev) => m.wordAtPoint(tiny, x, 10, { ...calm, prev: { w: prev, line: 0 } })?.w;
    assert.deepEqual([tinyAt(43, 0), tinyAt(44.5, 0), tinyAt(47.5, 2), tinyAt(49, 2)], [0, 1, 1, 2], 'a one-letter word beside the end can always be reached');
    assert.deepEqual(m.boxOfWord(lines, 4)?.line, 1);
    assert.deepEqual([m.edgeSpeed(5, 0, 400, 48, 14) < 0, m.edgeSpeed(200, 0, 400, 48, 14), m.edgeSpeed(395, 0, 400, 48, 14) > 0, m.edgeSpeed(-30, 0, 400, 48, 14)], [true, 0, true, -14], 'the text scrolls by itself only at its edges, faster nearer them');

    /* cut and join */
    const r = new m.TextRun(world({ ...kit, overlap: true }));
    const a1 = r.mark('lk', 2, 2, 'act');
    const a2 = r.mark('lk', 3, 3, 'act');
    r.mark('lk', 4, 4, 'quote');
    assert.equal(m.besidePieces(r, r.seg(a1)).after?.id, a2, 'the piece of the same group right after');
    assert.equal(m.besidePieces(r, r.seg(a2)).before?.id, a1, '…and right before');
    assert.equal(m.besidePieces(r, r.seg(a2)).after, null, 'a piece of another group beside is not joined');
    assert.equal(r.markRecord(a1).fields.beside, 1, 'the record says how many of its group stand beside it (a tool\'s "when")');
    const [jo] = m.textObjects(r, { prefix: 'j' });
    assert.ok(jo.perform({ set: { 'a.join': '1' } }, { a: [{ object: jo.id, at: { mark: a1 } }] }), 'set a.join');
    assert.deepEqual(r.state().segs.filter((g) => g.cat === 'act').map((g) => [g.a, g.b]), [[2, 3]], 'two pieces became one');
    assert.ok(jo.split(r.state().segs.find((g) => g.cat === 'act').id, 3));
    assert.deepEqual(r.state().segs.filter((g) => g.cat === 'act').map((g) => [g.a, g.b]), [[2, 2], [3, 3]], 'cut in two again');
    const ids = r.state().segs.filter((g) => g.cat === 'act').map((g) => g.id);
    assert.ok(jo.join(ids[1], ids[0]), 'join in either order');
    const rs = new m.TextRun(world({ ...kit, split: false }));
    const b1 = rs.mark('lk', 2, 2, 'act'); rs.mark('lk', 3, 3, 'act');
    assert.equal(m.besideOf(rs, rs.seg(b1)), null, 'a kit that does not split: no join either');
    /* a handle pulled into a piece of its own group: one piece, also where pieces may not overlap (a new mark cuts back as before) */
    const rk = new m.TextRun(world(kit));
    const k1 = rk.mark('lk', 2, 3, 'act');
    rk.mark('lk', 6, 8, 'act');
    assert.ok(rk.resize(k1, 2, 6));
    assert.deepEqual(rk.state().segs.filter((g) => g.cat === 'act').map((g) => [g.a, g.b]), [[2, 8]], 'pulled into its own group: joined');
    rk.mark('lk', 10, 12, 'act');
    rk.mark('lk', 12, 14, 'act');
    assert.deepEqual(rk.state().segs.filter((g) => g.cat === 'act' && g.a >= 10).map((g) => [g.a, g.b]), [[10, 11], [12, 14]], 'a new mark over its own group still cuts back (the engine before)');

    /* a tap on another word of the chosen piece keeps it and moves the word touched; the same word again: the next thing */
    const rt = new m.TextRun(world({ ...kit, overlap: true }));
    const p = rt.mark('lk', 2, 5, 'act');
    const tp = (w, sel) => m.tapAt(rt, 'x', 'lk', w, { takes: null, group: null, selected: [{ object: 'x', at: sel }] }).at.at;
    assert.deepEqual(tp(4, { mark: p, w: 2 }), { mark: p, g: 'act', w: 4 }, 'another word of the chosen piece: the same piece, the word moved');
    assert.deepEqual(tp(2, { mark: p, w: 2 }), { t: 'lk', a: 2, b: 2 }, 'the same word again: on to the word itself');
    ok('which word a finger means (never a gap, calm ends, edges scroll); cut and join of pieces; a handle pulled into its own group joins; a tap moves the word in the chosen piece');
  }

  /* -- 6. the view ------------------------------------------------------------------------------------------------------- */
  {
    const r = new m.TextRun(world({ ...kit, overlap: true }));
    const [o, oi] = m.textObjects(r, { prefix: 'v', groups: () => groups, marks });
    const s1 = r.mark('lk', 2, 6, 'g1');
    const s2 = r.mark('lk', 4, 9, 'g2');
    r.note(s1, 'Notatka próbna');
    const end = r.mark('iz', 0, 1, null);
    r.link(s2, end, 'citation');
    const view = (z, more = {}) => ({ groups, members: o.members(), only: null, found: [], zoom: z, layers: [], ghost: null, ...more });
    const draw = (z, more = {}, props = {}) => m.html(m.TextView, { object: o, view: view(z, more), hand: null, selected: [], locked: false, onApply() {}, onSelect() {}, onDirect() {}, size: { width: 390, height: 600 }, ...props });
    const words = r.text('lk').words;
    const reading = draw(1);
    assert.equal((reading.match(/data-w="/g) ?? []).length, words, 'reading: every word');
    assert.ok(reading.includes('is-zoom-1'));
    assert.ok(/tx-letter tx-v2[^>]*>U</.test(reading) && /tx-letter tx-c1[^>]*>W</.test(reading), 'both letters, in their colours (own colour as --txc-1)');
    assert.ok(reading.includes('is-lane-1'), 'the second group on a lower line');
    assert.ok(/is-line-solid/.test(reading) && /is-line-double/.test(reading), 'two lines of their own kinds');
    assert.ok(/data-link="[^"]+" data-from="/.test(reading), 'a link number');
    assert.ok(!/style="/.test(reading), 'no inline style');
    const over = draw(0);
    assert.equal((over.match(/data-w="/g) ?? []).length, 0, 'overview: no words');
    assert.equal((over.match(/class="txo-row"/g) ?? []).length, r.text('lk').verses.length, 'overview: a row per verse');
    assert.ok(/txo-cell is-on tx-v2/.test(over) && /is-more/.test(over), 'colour bands, two groups marked');
    const close = draw(2, {}, { selected: [{ object: o.id, at: { mark: s1 } }] });
    assert.equal((close.match(/class="tx-v"/g) ?? []).length, 1, 'close: one verse');
    assert.ok(close.includes('Notatka próbna') && close.includes('txo-piece'), 'close: the pieces and their notes');
    assert.ok((close.match(/data-hseg="/g) ?? []).length >= 4, 'close: the handles of the pieces');
    const only = draw(1, { only: 'g1' });
    assert.ok(only.includes('is-only') && only.includes('is-shown'), 'only this one');
    const found = draw(1, { found: o.find('księgę') });
    assert.equal((found.match(/is-found/g) ?? []).length, 3, 'found, marked');
    const marking = draw(1, {}, { hand: { tool: { id: 't', on: ['word'] }, takes: ['word', 'phrase'], group: groups[0] } });
    assert.ok(marking.includes('is-marking'));
    const iz = m.html(m.TextView, { object: oi, view: view(1), hand: null, selected: [], locked: true, onApply() {}, onSelect() {}, size: { width: 390, height: 600 } });
    assert.equal((iz.match(/data-w="/g) ?? []).length, r.text('iz').words, 'the other object: its own text only');
    assert.ok(!iz.includes('data-vn'), 'locked: no verse buttons');
    assert.equal(m.groupTone('#aa3377', 1, m.ownColours(['v1', '#aa3377'])), 'c1');
    assert.equal(m.groupTone('v4', 0, []), 'v4');
    assert.equal(m.groupTone('accent', 0, []), 'accent');
    /* the text lab of slides draws with the same drawing */
    const lab = m.html(m.TextLab, { run: r, locked: false, onReset() {} });
    assert.equal((lab.match(/data-w="/g) ?? []).length, r.world.texts.reduce((n, x) => n + x.words, 0), 'the text lab: every word of every text');
    assert.ok(lab.includes('is-lane-1') && /data-link=/.test(lab) && !/style="/.test(lab), 'the text lab: lanes, link numbers, no inline style');
    ok('view: reading (every word, two letters and lines), overview (bands, no words), close (one verse, handles, notes), only, found, hand; the text lab shares the drawing');
  }
  {
    /* SCREEN §8 — links as lines: a link with both ends in this object keeps no number (the view draws its line after measuring); an end
       in another object keeps its number; a text that may get links has the room for lines from the start (`is-lining`); chosen and pale */
    const r = new m.TextRun(world({ ...kit, overlap: true }));
    const [o] = m.textObjects(r, { prefix: 'w', groups: () => groups, marks });
    const here = r.connect({ t: 'lk', a: 2, b: 2 }, { t: 'lk', a: 12, b: 12 }, 'citation');
    const away = r.connect({ t: 'lk', a: 20, b: 20 }, { t: 'iz', a: 0, b: 0 }, 'citation');
    const s1 = r.mark('lk', 30, 32, 'g1');
    const view = { groups, members: o.members(), only: null, found: [], zoom: 1, layers: [], ghost: null };
    const draw = (more = {}, props = {}) => m.html(m.TextView, { object: o, view: { ...view, ...more }, hand: null, selected: [], locked: false, onApply() {}, onSelect() {}, size: { width: 390, height: 600 }, ...props });
    const plain = draw();
    assert.ok(!plain.includes(`data-link="${here}"`), 'both ends here: no number (a line)');
    assert.ok(plain.includes(`data-link="${away}"`), 'the other end in another object: its number');
    assert.ok(plain.includes('is-lining'), 'room for lines from the start');
    assert.ok(!/style="/.test(plain), 'no inline style');
    const fresh = m.textObjects(new m.TextRun(world({ ...kit, overlap: true })), { prefix: 'z', groups: () => groups, marks })[0];
    assert.ok(m.html(m.TextView, { object: fresh, view, hand: null, selected: [], locked: false, onApply() {}, onSelect() {}, size: { width: 390, height: 600 } }).includes('is-lining'), 'a text with link kinds and no link yet: the room already');
    const chosen = draw({}, { selected: [{ object: o.id, at: { link: away } }] });
    assert.ok(/class="tx-num[^"]*is-picked/.test(chosen), 'a chosen link: its number stronger');
    const pale = draw({ pale: { groups: ['g1'], links: [{ object: o.id, at: { link: away } }] } });
    assert.ok(/tx-seg[^"]*is-pale/.test(pale) && /class="tx-num[^"]*is-pale/.test(pale), 'pale: the marks of a done group, a done link');
    assert.ok(!/tx-seg[^"]*is-pale/.test(plain), 'nothing pale by itself');
    void s1;
    /* the corners: two floats keep them free, the text begins beside them; on the bench a lifted handle is said, not drawn */
    const corners = { tl: { w: 72, h: 72 }, tr: { w: 0, h: 0 }, bl: { w: 60, h: 60 }, br: { w: 80, h: 80 } };
    const benched = draw({}, { corners });
    assert.ok(benched.includes('txo-corner is-tl') && !benched.includes('txo-corner is-tr') && benched.includes('is-benched'), 'the top-left corner kept free, the empty one not');
    assert.equal(o.notice(), null);
    o.tell('x'); assert.deepEqual(o.notice(), { text: 'x', danger: false }); o.tell(null);
    ok('view: links with both ends here drawn as lines (no number), an end elsewhere numbered; room for lines from the start; chosen, pale; corners kept free; notice');
  }
  {
    /* 2026-12-26 — the links beside the text (pure, `textLines.ts`): no piece of a line inside the column, a number in the margin at the
       height of each passage and one under its words, an arrow at the place that carries, several at one line apart */
    const lh = 40; const H = 18; const size = 16;
    const word = (line, l, r) => ({ l, r, t: line * lh + (lh - H) / 2, b: line * lh + (lh + H) / 2 });
    const lineWords = [0, 1, 2, 3, 4, 5].map((line) => [0, 1, 2, 3, 4, 5].map((i) => word(line, 40 + i * 50, 80 + i * 50)));
    const [left, right, room] = [40, 330, 32];
    const end = (key, line, i, look) => ({ key, look, lines: m.linesOf([lineWords[line][i]]) });
    const links = [
      { id: 'l1', chars: 1, ends: [end('a', 1, 0, 'rests'), end('b', 1, 4, 'carries')] },
      { id: 'l2', chars: 1, ends: [end('c', 3, 5, 'joined'), end('a', 2, 1, 'joined')] },
      { id: 'l3', chars: 1, ends: [end('a', 1, 0, 'rests'), end('d', 5, 2, 'carries')] },
      { id: 'l4', chars: 2, ends: [end('e', 0, 5, 'carries'), end('f', 4, 4, 'rests')] }
    ];
    const out = [{ id: 'l5', chars: 1, side: 'r', end: end('g', 3, 3, 'rests') }];
    const laid = m.layInside(links, out, { left, right, room, size });
    assert.equal(laid.routes.length, 4);
    for (const r of laid.routes) {
      assert.ok(r.pts.every(([x]) => x < left || x > right) && (r.pts.every(([x]) => x < left) || r.pts.every(([x]) => x > right)), `${r.id}: the whole line in one margin (${r.d})`);
      assert.ok(r.pts.every(([x]) => x > left - room && x < right + room), `${r.id}: within the margin`);
      assert.equal(r.d, r.pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' '));
    }
    const middle = (x) => (x.t + x.b) / 2;
    for (const [i, l] of links.entries()) l.ends.forEach((e, k) => {
      const dock = laid.routes[i].docks[k];
      assert.ok(Math.abs(dock.y - middle(e.lines[0])) <= 2.5 * size, `${l.id}: its number at the height of its passage`);
      assert.equal(dock.look, e.look);
    });
    /* the arrow points at the text: its tip is the point nearest to it */
    const xsOf = (d) => [...d.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)].map((x) => Number(x[1]));
    for (const r of laid.routes) for (const d of r.docks.filter((x) => x.look === 'carries')) {
      const xs = xsOf(d.d); const tip = r.pts[0][0] < left ? Math.max(...xs) : Math.min(...xs);
      assert.ok(tip === xs[0] && xs.filter((x) => x === tip).length === 1, `${r.id}: an arrow with its tip at the text`);
    }
    /* numbers in one margin never over each other; lines in one margin in lanes of their own where they pass the same height */
    const docks = laid.routes.flatMap((r) => r.docks.map((d) => ({ ...d, left: d.x < left })));
    for (const side of [true, false]) {
      const ys = [...docks.filter((d) => d.left === side).map((d) => d.y), ...(side ? [] : [laid.docks.get('l5').y])].sort((x, y) => x - y);
      assert.ok(ys.every((y, i) => i === 0 || y - ys[i - 1] >= size), `numbers apart (${ys.join(', ')})`);
    }
    const ups = laid.routes.map((r) => ({ id: r.id, x: r.pts[1][0], a: Math.min(r.pts[1][1], r.pts[2][1]), b: Math.max(r.pts[1][1], r.pts[2][1]) }));
    for (const [i, u] of ups.entries()) for (const w of ups.slice(i + 1)) assert.ok(u.x !== w.x || u.b < w.a || w.b < u.a, `${u.id} and ${w.id}: not one line over the other`);
    /* every end marked, also the one of a link that goes on to another sheet; the numbers under one line of words apart */
    assert.deepEqual(laid.marks.map((x) => `${x.id}:${x.end}`).sort(), ['l1:0', 'l1:1', 'l2:0', 'l2:1', 'l3:0', 'l3:1', 'l4:0', 'l4:1', 'l5:0']);
    const [m1, m3] = [laid.marks.find((x) => x.id === 'l1' && x.end === 0), laid.marks.find((x) => x.id === 'l3' && x.end === 0)];
    assert.ok(Math.abs(m1.badge.x - m3.badge.x) >= size * 0.875 && m1.under !== m3.under, 'two links at one word: two numbers, two lines under it');
    ok('links beside the text: the line in the margin only, numbers at the height of the passages and under them, the arrow at the place that carries, nothing over anything');
    /* the bench's circle over the beginning of a margin: the other margin; over both: the numbers just below it */
    const other = m.layInside([links[2]], [], { left, right, room, size, free: { l: 72, r: 0 } });
    assert.ok(other.routes[0].pts.every(([x]) => x > right), 'the other margin while a circle covers the near one');
    const both = m.layInside([links[0], links[2]], [], { left, right, room, size, free: { l: 72, r: 90 } });
    assert.ok(both.routes.every((r) => r.pts[0][0] < left && r.docks.every((d) => d.y >= 72 + size / 2)), 'both covered: where the numbers stay nearer to their words, below the circle');
    /* a passage on two lines: underlined on both, one number */
    const wrapped = m.layInside([], [{ id: 'w', chars: 1, side: 'l', end: { key: 'w', look: 'rests', lines: m.linesOf([lineWords[0][5], lineWords[1][0]]) } }], { left, right, room, size });
    assert.equal((wrapped.marks[0].under.match(/M/g) ?? []).length, 2);
    ok('a covered margin is left out, or its numbers stand below what covers it; a passage over two lines is underlined on both');
    /* from sheet to sheet: only the strip; folded or scrolled out at the sheet's edge */
    const at = (sheet, l, r, side, tip, y, look) => ({ sheet, l, r, side, tip, y, top: 100, bottom: 400, look });
    assert.deepEqual([m.sidesOf({ l: 0, r: 100 }, { l: 116, r: 200 }, 'l'), m.sidesOf({ l: 116, r: 200 }, { l: 0, r: 100 }, 'l'), m.sidesOf({ l: 0, r: 100 }, { l: 0, r: 100 }, 'r')], [['r', 'l'], ['l', 'r'], ['r', 'r']]);
    const across = m.layAcross([
      { id: 'x1', chars: 1, ends: [at('s1', 0, 300, 'r', 270, 150, 'rests'), at('s2', 316, 600, 'l', 346, 250, 'carries')] },
      { id: 'x2', chars: 1, ends: [at('s1', 0, 300, 'r', null, 100, 'rests'), at('s2', 316, 600, 'l', 346, 200, 'carries')] },
      { id: 'x3', chars: 1, ends: [at('s1', 0, 300, 'r', null, 100, 'rests'), at('s2', 316, 600, 'l', null, 400, 'carries')] }
    ], { size, gap: 16 });
    for (const r of across) assert.ok(r.pts[1][0] > 300 && r.pts[1][0] < 316 && r.pts[1][0] === r.pts[2][0], `${r.id}: up and down only in the strip (${r.d})`);
    assert.equal(new Set(across.map((r) => r.pts[1][0])).size, 3, 'three lines, three lanes');
    assert.ok(Math.abs(across[1].pts[0][1] - across[2].pts[0][1]) >= size && across[1].pts[0][1] >= 100 && across[2].pts[3][1] <= 400, 'at the edge of a sheet: one below the other, inside it');
    ok('from sheet to sheet: the line in the strip between the columns, each in a lane of its own; words not seen: the numbers at the edge of the sheet');
    assert.deepEqual(m.spread([10, 10, 50], () => 10), [5, 15, 50]);
    assert.deepEqual(m.spread([2, 3], () => 10, 8), [8, 18]);
    ok('spread: apart, each as near as it can be to where it belongs');
  }
  {
    /* 2026-12-26 — what rests on what: the text listed later carries, whichever was touched first; in one text the place touched second;
       a kind that joins equals (`mutual`, or the pairs of a structure) has no arrow. Joined again the other way round: the link turns */
    const r = new m.TextRun(world({ ...kit, overlap: true, linkKinds: [...kit.linkKinds, { id: 'like', label: 'like', mutual: true }] }));
    const link = (id) => r.state().links.find((l) => l.id === id);
    const x = r.connect({ t: 'iz', a: 0, b: 0 }, { t: 'lk', a: 20, b: 20 }, 'citation');
    assert.equal(r.seg(r.carrier(link(x))).t, 'iz', 'the later listed text carries');
    const y = r.connect({ t: 'lk', a: 2, b: 2 }, { t: 'lk', a: 12, b: 12 }, 'citation');
    assert.equal(r.seg(r.carrier(link(y))).a, 12);
    const { a, b, n } = link(y);
    assert.equal(r.connect(b, a, 'citation'), y);
    assert.ok(r.seg(r.carrier(link(y))).a === 2 && link(y).n === n && r.state().links.length === 2, 'turned: the same link, the other way round');
    const z = r.connect({ t: 'lk', a: 4, b: 4 }, { t: 'lk', a: 14, b: 14 }, 'like');
    assert.equal(r.carrier(link(z)), null);
    const [o] = m.textObjects(r, { prefix: 'w', groups: () => groups, marks });
    const said = (id) => o.words({ object: o.id, at: { link: id } });
    assert.ok(!said(y).includes('↔') && said(z).includes('↔'), `in words: ${said(y)} / ${said(z)}`);
    ok('what rests on what: by the order of the texts, in one text by the order of the touch, none between equals; turned by joining the other way round');
  }

  console.log(`\napp-text-object-check: ${passed} checks passed`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
